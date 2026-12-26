import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { hashPassword, verifyPassword } from '../services/security.js';
import type { Role, SessionUser } from '../types.js';
import { loadSessionUser, requireAuth } from '../middleware/auth.js';
import { passwordSchema, usernameSchema } from '../services/validation.js';

const loginSchema = z.object({ username: z.string().trim().min(1), password: z.string().min(1) });
const bootstrapSchema = z.object({ username: usernameSchema, password: passwordSchema });
const passwordChangeSchema = z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema });
interface CountRow extends RowDataPacket { count: number }
interface UserRow extends RowDataPacket, SessionUser { password_hash: string; role: Role; session_version: number }

export async function authRoutes(app: FastifyInstance) {
  app.get('/auth/status', async () => {
    const db = getDb();
    const [countRows] = await db.query<CountRow[]>('SELECT COUNT(*) as count FROM users');
    return { needsBootstrap: countRows[0].count === 0 };
  });

  app.get('/auth/me', async (request) => ({ user: await loadSessionUser(request) }));

  app.post('/auth/bootstrap', async (request, reply) => {
    const db = getDb();
    const [countRows] = await db.query<CountRow[]>('SELECT COUNT(*) as count FROM users');
    const userCount = countRows[0];
    if (userCount.count > 0) return reply.code(409).send({ message: 'Bootstrap wurde bereits abgeschlossen.' });
    const body = bootstrapSchema.parse(request.body);
    const user: SessionUser = { id: randomUUID(), name: body.username, role: 'owner' };
    await db.execute(
      'INSERT INTO users (id, name, password_hash, role) VALUES (?, ?, ?, ?)',
      [user.id, user.name, await hashPassword(body.password), user.role]
    );
    request.session.set('user', { id: user.id, version: 1 });
    return { user };
  });

  app.post('/auth/login', async (request, reply) => {
    const db = getDb();
    const body = loginSchema.parse(request.body);
    const [rows] = await db.execute<UserRow[]>(
      'SELECT id, name, password_hash, role, session_version FROM users WHERE name = ? LIMIT 1',
      [body.username]
    );
    const row = rows[0];
    if (!row || !(await verifyPassword(body.password, row.password_hash))) return reply.code(401).send({ message: 'Benutzername oder Passwort ist falsch.' });
    const user = { id: row.id, name: row.name, role: row.role };
    request.session.set('user', { id: row.id, version: row.session_version });
    return { user };
  });

  app.put('/auth/password', { preHandler: requireAuth() }, async (request, reply) => {
    const body = passwordChangeSchema.parse(request.body);
    const id = request.session.get('user')!.id;
    const [rows] = await getDb().execute<UserRow[]>('SELECT password_hash, session_version FROM users WHERE id = ?', [id]);
    if (!(await verifyPassword(body.currentPassword, rows[0].password_hash))) return reply.code(400).send({ message: 'Das aktuelle Passwort ist falsch.' });
    // Die neue Version meldet alle anderen Sitzungen dieses Kontos ab.
    const version = rows[0].session_version + 1;
    await getDb().execute('UPDATE users SET password_hash = ?, session_version = ? WHERE id = ?', [await hashPassword(body.newPassword), version, id]);
    request.session.set('user', { id, version });
    return { ok: true };
  });

  app.post('/auth/logout', async (request) => { request.session.delete(); return { ok: true }; });
}
