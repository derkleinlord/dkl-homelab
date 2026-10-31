import Fastify, { type FastifyError } from 'fastify';
import cors from '@fastify/cors';
import secureSession from '@fastify/secure-session';
import websocket from '@fastify/websocket';
import { createHash } from 'node:crypto';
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
await app.register(cors, { origin: env.FRONTEND_ORIGIN, credentials: true });
await app.register(secureSession, { key: createHash('sha256').update(env.SESSION_SECRET).digest(), cookie: { path: '/', httpOnly: true, sameSite: 'lax' } });
await app.register(websocket);
await app.register(authRoutes, { prefix: '/api' });
await app.register(dashboardRoutes, { prefix: '/api' });
await app.register(proxmoxRoutes, { prefix: '/api' });
await app.register(synologyRoutes, { prefix: '/api' });
await app.register(mySpeedRoutes, { prefix: '/api' });
await app.register(serverRoutes, { prefix: '/api' });
await app.register(homeAssistantRoutes, { prefix: '/api' });

app.setErrorHandler((error: FastifyError, _request, reply) => {
  app.log.error(error);
  reply.code(error.statusCode ?? 500).send({ message: error.message || 'Unerwarteter Fehler.' });
});

await app.listen({ port: env.PORT, host: '0.0.0.0' });
