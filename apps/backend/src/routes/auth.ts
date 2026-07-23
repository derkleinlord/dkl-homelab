import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db } from '../db/database.js';
import { hashPassword, verifyPassword } from '../services/security.js';
import type { Role, SessionUser } from '../types.js';

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });
const bootstrapSchema = loginSchema.extend({ name: z.string().min(2) });

export async function authRoutes(app: FastifyInstance) {
  app.get('/auth/me', async (request) => ({ user: request.session.get('user') ?? null }));

  app.post('/auth/bootstrap', async (request, reply) => {
    const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
    if (userCount.count > 0) return reply.code(409).send({ message: 'Bootstrap wurde bereits abgeschlossen.' });
    const body = bootstrapSchema.parse(request.body);
    const user: SessionUser = { id: randomUUID(), name: body.name, email: body.email, role: 'owner' };
    db.prepare('INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)')
      .run(user.id, user.name, user.email, await hashPassword(body.password), user.role);
    request.session.set('user', user);
    return { user };
  });

  app.post('/auth/login', async (request, reply) => {
    const body = loginSchema.parse(request.body);
    const row = db.prepare('SELECT id, name, email, password_hash, role FROM users WHERE email = ?').get(body.email) as (SessionUser & { password_hash: string; role: Role }) | undefined;
    if (!row || !(await verifyPassword(body.password, row.password_hash))) return reply.code(401).send({ message: 'E-Mail oder Passwort ist falsch.' });
    const user = { id: row.id, name: row.name, email: row.email, role: row.role };
    request.session.set('user', user);
    return { user };
  });

  app.post('/auth/logout', async (request) => { request.session.delete(); return { ok: true }; });
}
