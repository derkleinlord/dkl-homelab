import type { FastifyReply, FastifyRequest } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import { getDb } from '../db/database.js';
import { hasPermission } from '../services/security.js';
import type { Permission, Role, SessionData as UserSession, SessionUser } from '../types.js';

declare module '@fastify/secure-session' { interface SessionData { user?: UserSession } }

/** Rolle und Existenz kommen immer aus der Datenbank, das Cookie nennt nur die ID. */
export async function loadSessionUser(request: FastifyRequest): Promise<SessionUser | null> {
  const session = request.session.get('user');
  if (!session) return null;
  const [rows] = await getDb().execute<(RowDataPacket & { id: string; name: string; role: Role; session_version: number })[]>(
    'SELECT id, name, role, session_version FROM users WHERE id = ?', [session.id]);
  const row = rows[0];
  // Cookies von vor dieser Version tragen noch keine Versionsnummer und gelten als Version 1.
  if (!row || row.session_version !== (session.version ?? 1)) return null;
  return { id: row.id, name: row.name, role: row.role };
}

export function requireAuth(permission: Permission = 'read') {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = await loadSessionUser(request);
    if (!user) return reply.code(401).send({ message: 'Anmeldung erforderlich.' });
    if (!hasPermission(user.role, permission)) return reply.code(403).send({ message: 'Keine ausreichenden Rechte.' });
  };
}
