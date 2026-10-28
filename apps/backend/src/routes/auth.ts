import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { hashPassword, verifyPassword } from '../services/security.js';
import type { Role, SessionUser } from '../types.js';

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });
const bootstrapSchema = loginSchema.extend({ name: z.string().min(2) });
interface CountRow extends RowDataPacket { count: number }
interface UserRow extends RowDataPacket, SessionUser { password_hash: string; role: Role }

export async function authRoutes(app: FastifyInstance) {
  app.get('/auth/status', async () => {
    const db = getDb();
    const [countRows] = await db.query<CountRow[]>('SELECT COUNT(*) as count FROM users');
    return { needsBootstrap: countRows[0].count === 0 };
  });

  app.get('/auth/me', async (request) => ({ user: request.session.get('user') ?? null }));

  app.post('/auth/bootstrap', async (request, reply) => {
    const db = getDb();
    const [countRows] = await db.query<CountRow[]>('SELECT COUNT(*) as count FROM users');
    const userCount = countRows[0];
    if (userCount.count > 0) return reply.code(409).send({ message: 'Bootstrap wurde bereits abgeschlossen.' });
    const body = bootstrapSchema.parse(request.body);
    const user: SessionUser = { id: randomUUID(), name: body.name, email: body.email, role: 'owner' };
    await db.execute(
      'INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)',
      [user.id, user.name, user.email, await hashPassword(body.password), user.role]
    );
    request.session.set('user', user);
    return { user };
  });

  app.post('/auth/login', async (request, reply) => {
    const db = getDb();
    const body = loginSchema.parse(request.body);
    const [rows] = await db.execute<UserRow[]>(
      'SELECT id, name, email, password_hash, role FROM users WHERE email = ? LIMIT 1',
      [body.email]
    );
    const row = rows[0];
    if (!row || !(await verifyPassword(body.password, row.password_hash))) return reply.code(401).send({ message: 'E-Mail oder Passwort ist falsch.' });
    const user = { id: row.id, name: row.name, email: row.email, role: row.role };
    request.session.set('user', user);
    return { user };
  });

  app.post('/auth/logout', async (request) => { request.session.delete(); return { ok: true }; });
}
