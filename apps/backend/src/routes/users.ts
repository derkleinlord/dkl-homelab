import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { loadSessionUser, requireAuth } from '../middleware/auth.js';
import { hashPassword } from '../services/security.js';
import { passwordSchema, usernameSchema } from '../services/validation.js';
import type { Role } from '../types.js';

const roleSchema = z.enum(['viewer', 'operator', 'admin', 'owner']);
const createSchema = z.object({ username: usernameSchema, password: passwordSchema, role: roleSchema });
const updateSchema = z.object({ role: roleSchema.optional(), password: passwordSchema.optional() });
const idSchema = z.object({ id: z.string().uuid() });
type UserRow = RowDataPacket & { id: string; role: Role };

const fail = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });
/** Admins verwalten nur Bediener und Betrachter, alles darüber bleibt Eigentümern vorbehalten. */
const mayManage = (actor: Role, target: Role) => actor === 'owner' || target === 'viewer' || target === 'operator';

async function inTransaction<T>(work: (connection: PoolConnection) => Promise<T>): Promise<T> {
  const connection = await getDb().getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

/** Sperrt die Eigentümer-Zeilen, damit nie der letzte verschwindet. */
async function lockTarget(connection: PoolConnection, id: string) {
  const [owners] = await connection.query<UserRow[]>("SELECT id FROM users WHERE role = 'owner' FOR UPDATE");
  const [rows] = await connection.execute<UserRow[]>('SELECT id, role FROM users WHERE id = ? FOR UPDATE', [id]);
  if (!rows[0]) throw fail(404, 'Benutzer wurde nicht gefunden.');
  return { target: rows[0], lastOwner: rows[0].role === 'owner' && owners.length === 1 };
}

export async function userRoutes(app: FastifyInstance) {
  app.get('/users', { preHandler: requireAuth('admin') }, async () => {
    const [users] = await getDb().query('SELECT id, name, role FROM users ORDER BY name');
    return { users };
  });

  // Nur Namen, für die Zuweisung von Aufgaben.
  app.get('/users/names', { preHandler: requireAuth() }, async () => {
    const [users] = await getDb().query('SELECT id, name FROM users ORDER BY name');
    return { users };
  });

  app.post('/users', { preHandler: requireAuth('admin') }, async (request) => {
    const body = createSchema.parse(request.body);
    const actor = (await loadSessionUser(request))!;
    if (!mayManage(actor.role, body.role)) throw fail(403, 'Diese Rolle darf nur ein Eigentümer vergeben.');
    const id = randomUUID();
    try {
      await getDb().execute('INSERT INTO users (id, name, password_hash, role) VALUES (?, ?, ?, ?)', [id, body.username, await hashPassword(body.password), body.role]);
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') throw fail(409, 'Dieser Benutzername ist schon vergeben.');
      throw error;
    }
    return { id };
  });

  app.put('/users/:id', { preHandler: requireAuth('admin') }, async (request) => {
    const { id } = idSchema.parse(request.params);
    const body = updateSchema.parse(request.body);
    const actor = (await loadSessionUser(request))!;
    if (id === actor.id && body.password) throw fail(400, 'Das eigene Passwort änderst du unter „Mein Konto“.');
    const passwordHash = body.password ? await hashPassword(body.password) : undefined;
    await inTransaction(async (connection) => {
      const { target, lastOwner } = await lockTarget(connection, id);
      if (!mayManage(actor.role, target.role) || (body.role && !mayManage(actor.role, body.role))) throw fail(403, 'Dafür sind Eigentümer-Rechte nötig.');
      if (body.role && body.role !== 'owner' && lastOwner) throw fail(400, 'Der letzte Eigentümer kann nicht herabgestuft werden.');
      if (body.role) await connection.execute('UPDATE users SET role = ? WHERE id = ?', [body.role, id]);
      if (passwordHash) await connection.execute('UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE id = ?', [passwordHash, id]);
    });
    return { ok: true };
  });

  app.delete('/users/:id', { preHandler: requireAuth('admin') }, async (request) => {
    const { id } = idSchema.parse(request.params);
    const actor = (await loadSessionUser(request))!;
    if (id === actor.id) throw fail(400, 'Das eigene Konto kann nicht gelöscht werden.');
    await inTransaction(async (connection) => {
      const { target, lastOwner } = await lockTarget(connection, id);
      if (!mayManage(actor.role, target.role)) throw fail(403, 'Dafür sind Eigentümer-Rechte nötig.');
      if (lastOwner) throw fail(400, 'Der letzte Eigentümer kann nicht gelöscht werden.');
      await connection.execute('DELETE FROM users WHERE id = ?', [id]);
    });
    return { ok: true };
  });
}
