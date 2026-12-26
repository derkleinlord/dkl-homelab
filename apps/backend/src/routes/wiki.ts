import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';

const titleSchema = z.string().trim().min(1).max(200);
const parentSchema = z.string().uuid().nullable();
const createSchema = z.object({ title: titleSchema, parentId: parentSchema.default(null) });
const updateSchema = z.object({ title: titleSchema, content: z.string().max(200_000), parentId: parentSchema, version: z.number().int().positive() });
const searchSchema = z.object({ q: z.string().trim().min(2).max(100) });
const idSchema = z.object({ id: z.string().uuid() });

type Node = RowDataPacket & { id: string; parentId: string | null };
const fail = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });

async function nextPosition(parentId: string | null) {
  const [rows] = await getDb().execute<(RowDataPacket & { next: number })[]>(
    'SELECT COALESCE(MAX(position) + 1, 0) AS next FROM wiki_pages WHERE parent_id <=> ?', [parentId]);
  return Number(rows[0].next);
}

export async function wikiRoutes(app: FastifyInstance) {
  app.get('/wiki', { preHandler: requireAuth() }, async () => {
    const [pages] = await getDb().query('SELECT id, parent_id AS parentId, title FROM wiki_pages ORDER BY position, title');
    return { pages };
  });

  app.get('/wiki/recent', { preHandler: requireAuth() }, async () => {
    const [pages] = await getDb().query(
      `SELECT p.id, p.title, p.updated_at AS updatedAt, u.name AS updatedByName
       FROM wiki_pages p LEFT JOIN users u ON u.id = p.updated_by ORDER BY p.updated_at DESC LIMIT 5`);
    return { pages };
  });

  app.get('/wiki/search', { preHandler: requireAuth() }, async (request) => {
    const { q } = searchSchema.parse(request.query);
    // % und _ sollen wörtlich gesucht werden.
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    const [rows] = await getDb().execute<RowDataPacket[]>(
      'SELECT id, title, content FROM wiki_pages WHERE title LIKE ? OR content LIKE ? ORDER BY updated_at DESC LIMIT 30', [like, like]);
    const results = rows.map((row) => {
      const content = String(row.content);
      const at = content.toLowerCase().indexOf(q.toLowerCase());
      const start = Math.max(at - 40, 0);
      return { id: row.id, title: row.title, snippet: (start ? '… ' : '') + content.slice(start, start + 120).replace(/\s+/g, ' ') };
    });
    return { results };
  });

  app.get('/wiki/:id', { preHandler: requireAuth() }, async (request) => {
    const { id } = idSchema.parse(request.params);
    const [rows] = await getDb().execute<RowDataPacket[]>(
      `SELECT p.id, p.parent_id AS parentId, p.title, p.content, p.version, p.updated_at AS updatedAt, u.name AS updatedByName
       FROM wiki_pages p LEFT JOIN users u ON u.id = p.updated_by WHERE p.id = ?`, [id]);
    if (!rows[0]) throw fail(404, 'Die Seite wurde nicht gefunden.');
    return { page: rows[0] };
  });

  app.post('/wiki', { preHandler: requireAuth('operate') }, async (request) => {
    const body = createSchema.parse(request.body);
    if (body.parentId) {
      const [parents] = await getDb().execute<RowDataPacket[]>('SELECT id FROM wiki_pages WHERE id = ?', [body.parentId]);
      if (!parents[0]) throw fail(404, 'Die übergeordnete Seite wurde nicht gefunden.');
    }
    const id = randomUUID();
    await getDb().execute('INSERT INTO wiki_pages (id, parent_id, title, content, position, updated_by) VALUES (?, ?, ?, ?, ?, ?)',
      [id, body.parentId, body.title, '', await nextPosition(body.parentId), request.session.get('user')!.id]);
    return { id };
  });

  app.put('/wiki/:id', { preHandler: requireAuth('operate') }, async (request) => {
    const { id } = idSchema.parse(request.params);
    const body = updateSchema.parse(request.body);
    const connection = await getDb().getConnection();
    try {
      await connection.beginTransaction();
      // Alle Knoten sperren, damit zwei gleichzeitige Verschiebungen keinen Kreis bilden.
      const [nodes] = await connection.query<Node[]>('SELECT id, parent_id AS parentId FROM wiki_pages FOR UPDATE');
      const parents = new Map(nodes.map((node) => [node.id, node.parentId]));
      if (!parents.has(id)) throw fail(404, 'Die Seite wurde nicht gefunden.');
      if (body.parentId && !parents.has(body.parentId)) throw fail(404, 'Die übergeordnete Seite wurde nicht gefunden.');
      for (let current = body.parentId; current; current = parents.get(current) ?? null) {
        if (current === id) throw fail(400, 'Eine Seite kann nicht unter sich selbst liegen.');
      }
      const [result] = await connection.execute<ResultSetHeader>(
        `UPDATE wiki_pages SET title = ?, content = ?, parent_id = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP, version = version + 1
         WHERE id = ? AND version = ?`,
        [body.title, body.content, body.parentId, request.session.get('user')!.id, id, body.version]);
      if (!result.affectedRows) throw fail(409, 'Die Seite wurde inzwischen an anderer Stelle geändert.');
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    return { version: body.version + 1 };
  });

  // Unterseiten bleiben erhalten und rücken eine Ebene nach oben.
  app.delete('/wiki/:id', { preHandler: requireAuth('operate') }, async (request) => {
    const { id } = idSchema.parse(request.params);
    const connection = await getDb().getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.execute<Node[]>('SELECT id, parent_id AS parentId FROM wiki_pages WHERE id = ? FOR UPDATE', [id]);
      if (rows[0]) {
        await connection.execute('UPDATE wiki_pages SET parent_id = ? WHERE parent_id = ?', [rows[0].parentId, id]);
        await connection.execute('DELETE FROM wiki_pages WHERE id = ?', [id]);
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
}
