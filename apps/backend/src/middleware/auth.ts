import type { FastifyReply, FastifyRequest } from 'fastify';
import { hasPermission } from '../services/security.js';
import type { Permission, SessionUser } from '../types.js';

declare module '@fastify/secure-session' { interface SessionData { user?: SessionUser } }

export function requireAuth(permission: Permission = 'read') {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = request.session.get('user');
    if (!user) return reply.code(401).send({ message: 'Anmeldung erforderlich.' });
    if (!hasPermission(user.role, permission)) return reply.code(403).send({ message: 'Keine ausreichenden Rechte.' });
  };
}
