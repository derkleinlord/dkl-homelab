import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';

const statusSchema = z.enum(['new', 'in_progress', 'waiting', 'done']);
const projectSchema = z.object({ name: z.string().trim().min(2).max(120), description: z.string().trim().max(2000).default('') });
const taskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(10_000).default(''),
  status: statusSchema.default('new'),
  priority: z.enum(['low', 'normal', 'high']).default('normal'),
  dueDate: z.string().date().nullable().default(null),
  assigneeId: z.string().uuid().nullable().default(null)
});
const moveSchema = z.object({ status: statusSchema, index: z.number().int().min(0) });
const idSchema = z.object({ id: z.string().uuid() });

const notFound = (what: string) => Object.assign(new Error(`${what} wurde nicht gefunden.`), { statusCode: 404 });

async function assertAssignee(id: string | null) {
  if (!id) return;
  const [rows] = await getDb().execute<RowDataPacket[]>('SELECT id FROM users WHERE id = ?', [id]);
  if (!rows[0]) throw notFound('Die zuständige Person');
}

async function nextPosition(projectId: string, status: string) {
  const [rows] = await getDb().execute<(RowDataPacket & { next: number })[]>(
    'SELECT COALESCE(MAX(position) + 1, 0) AS next FROM work_packages WHERE project_id = ? AND status = ?', [projectId, status]);
  return Number(rows[0].next);
}

export async function projectRoutes(app: FastifyInstance) {
  app.get('/projects', { preHandler: requireAuth() }, async () => {
    const [projects] = await getDb().query<RowDataPacket[]>(
      `SELECT p.id, p.name, p.description, COUNT(w.id) AS total, COALESCE(SUM(w.status = 'done'), 0) AS done
       FROM projects p LEFT JOIN work_packages w ON w.project_id = p.id
       GROUP BY p.id, p.name, p.description, p.created_at ORDER BY p.created_at`);
    return { projects: projects.map((project) => ({ ...project, total: Number(project.total), done: Number(project.done) })) };
  });

  app.post('/projects', { preHandler: requireAuth('operate') }, async (request) => {
    const body = projectSchema.parse(request.body);
    const id = randomUUID();
    await getDb().execute('INSERT INTO projects (id, name, description) VALUES (?, ?, ?)', [id, body.name, body.description]);
    return { id };
  });

  app.put('/projects/:id', { preHandler: requireAuth('operate') }, async (request) => {
    const { id } = idSchema.parse(request.params);
    const body = projectSchema.parse(request.body);
    const [result] = await getDb().execute<ResultSetHeader>('UPDATE projects SET name = ?, description = ? WHERE id = ?', [body.name, body.description, id]);
    if (!result.affectedRows) throw notFound('Das Projekt');
    return { ok: true };
  });

  app.delete('/projects/:id', { preHandler: requireAuth('operate') }, async (request) => {
    const { id } = idSchema.parse(request.params);
    await getDb().execute('DELETE FROM projects WHERE id = ?', [id]);
    return { ok: true };
  });

  app.get('/projects/:id', { preHandler: requireAuth() }, async (request) => {
    const { id } = idSchema.parse(request.params);
    const [projects] = await getDb().execute<RowDataPacket[]>('SELECT id, name, description FROM projects WHERE id = ?', [id]);
    if (!projects[0]) throw notFound('Das Projekt');
    const [tasks] = await getDb().execute(
      `SELECT w.id, w.title, w.description, w.status, w.priority, DATE_FORMAT(w.due_date, '%Y-%m-%d') AS dueDate,
              w.assignee_id AS assigneeId, u.name AS assigneeName
       FROM work_packages w LEFT JOIN users u ON u.id = w.assignee_id
       WHERE w.project_id = ? ORDER BY w.position, w.created_at`, [id]);
    return { project: projects[0], tasks };
  });

  app.post('/projects/:id/tasks', { preHandler: requireAuth('operate') }, async (request) => {
    const projectId = idSchema.parse(request.params).id;
    const body = taskSchema.parse(request.body);
    const [projects] = await getDb().execute<RowDataPacket[]>('SELECT id FROM projects WHERE id = ?', [projectId]);
    if (!projects[0]) throw notFound('Das Projekt');
    await assertAssignee(body.assigneeId);
    const id = randomUUID();
    await getDb().execute(
      `INSERT INTO work_packages (id, project_id, title, description, status, priority, due_date, assignee_id, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, projectId, body.title, body.description, body.status, body.priority, body.dueDate, body.assigneeId, await nextPosition(projectId, body.status)]);
    return { id };
  });

  app.get('/tasks/mine', { preHandler: requireAuth() }, async (request) => {
    const [tasks] = await getDb().execute(
      `SELECT w.id, w.title, DATE_FORMAT(w.due_date, '%Y-%m-%d') AS dueDate, p.id AS projectId, p.name AS projectName
       FROM work_packages w JOIN projects p ON p.id = w.project_id
       WHERE w.assignee_id = ? AND w.status <> 'done' AND w.due_date IS NOT NULL
       ORDER BY w.due_date, w.created_at LIMIT 8`, [request.session.get('user')!.id]);
    return { tasks };
  });

  app.put('/tasks/:id', { preHandler: requireAuth('operate') }, async (request) => {
    const { id } = idSchema.parse(request.params);
    const body = taskSchema.parse(request.body);
    const [rows] = await getDb().execute<(RowDataPacket & { project_id: string; status: string; position: number })[]>(
      'SELECT project_id, status, position FROM work_packages WHERE id = ?', [id]);
    const current = rows[0];
    if (!current) throw notFound('Die Aufgabe');
    await assertAssignee(body.assigneeId);
    const position = current.status === body.status ? current.position : await nextPosition(current.project_id, body.status);
    await getDb().execute(
      'UPDATE work_packages SET title = ?, description = ?, status = ?, priority = ?, due_date = ?, assignee_id = ?, position = ? WHERE id = ?',
      [body.title, body.description, body.status, body.priority, body.dueDate, body.assigneeId, position, id]);
    return { ok: true };
  });

  app.put('/tasks/:id/move', { preHandler: requireAuth('operate') }, async (request) => {
    const { id } = idSchema.parse(request.params);
    const body = moveSchema.parse(request.body);
    const connection = await getDb().getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.execute<(RowDataPacket & { project_id: string })[]>('SELECT project_id FROM work_packages WHERE id = ? FOR UPDATE', [id]);
      if (!rows[0]) throw notFound('Die Aufgabe');
      const [column] = await connection.execute<(RowDataPacket & { id: string })[]>(
        'SELECT id FROM work_packages WHERE project_id = ? AND status = ? AND id <> ? ORDER BY position, created_at FOR UPDATE',
        [rows[0].project_id, body.status, id]);
      const order = column.map((row) => row.id);
      order.splice(body.index, 0, id);
      await connection.execute('UPDATE work_packages SET status = ? WHERE id = ?', [body.status, id]);
      for (const [position, taskId] of order.entries()) {
        await connection.execute('UPDATE work_packages SET position = ? WHERE id = ?', [position, taskId]);
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    return { ok: true };
  });

  app.delete('/tasks/:id', { preHandler: requireAuth('operate') }, async (request) => {
    const { id } = idSchema.parse(request.params);
    await getDb().execute('DELETE FROM work_packages WHERE id = ?', [id]);
    return { ok: true };
  });
}
