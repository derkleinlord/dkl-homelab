import Fastify, { type FastifyError } from 'fastify';
import cors from '@fastify/cors';
import secureSession from '@fastify/secure-session';
import websocket from '@fastify/websocket';
import { createHash } from 'node:crypto';
import { ZodError } from 'zod';
import { validationMessage } from './services/validation.js';
import { userRoutes } from './routes/users.js';
import { projectRoutes } from './routes/projects.js';
import { wikiRoutes } from './routes/wiki.js';
import { env } from './config/env.js';
import { initializeDatabase } from './db/database.js';
import { authRoutes } from './routes/auth.js';
import { dashboardRoutes } from './routes/dashboard.js';
import { proxmoxRoutes } from './routes/proxmox.js';
import { synologyRoutes } from './routes/synology.js';
import { mySpeedRoutes } from './routes/myspeed.js';
import { serverRoutes } from './routes/servers.js';
import { homeAssistantRoutes } from './routes/homeAssistant.js';

const app = Fastify({ logger: true });
await initializeDatabase();
// Muss vor den Routen stehen, sonst gilt der Behandler für sie nicht.
app.setErrorHandler((error: FastifyError, _request, reply) => {
  if (error instanceof ZodError) return reply.code(400).send({ message: validationMessage(error) });
  app.log.error(error);
  reply.code(error.statusCode ?? 500).send({ message: error.message || 'Unerwarteter Fehler.' });
});

await app.register(cors, { origin: env.FRONTEND_ORIGIN, credentials: true, methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'] });
await app.register(secureSession, { key: createHash('sha256').update(env.SESSION_SECRET).digest(), cookie: { path: '/', httpOnly: true, sameSite: 'lax' } });
await app.register(websocket);
await app.register(authRoutes, { prefix: '/api' });
await app.register(dashboardRoutes, { prefix: '/api' });
await app.register(proxmoxRoutes, { prefix: '/api' });
await app.register(synologyRoutes, { prefix: '/api' });
await app.register(mySpeedRoutes, { prefix: '/api' });
await app.register(serverRoutes, { prefix: '/api' });
await app.register(homeAssistantRoutes, { prefix: '/api' });
await app.register(userRoutes, { prefix: '/api' });
await app.register(projectRoutes, { prefix: '/api' });
await app.register(wikiRoutes, { prefix: '/api' });

await app.listen({ port: env.PORT, host: '0.0.0.0' });
