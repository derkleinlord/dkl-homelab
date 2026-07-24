import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';

type ConnectionRow = RowDataPacket & { name: string };

export async function dashboardRoutes(app: FastifyInstance) {
  app.get('/dashboard', { preHandler: requireAuth() }, async () => {
    const [connections] = await getDb().query<ConnectionRow[]>('SELECT name FROM proxmox_connections ORDER BY created_at');
    return {
      cards: { servers: connections.length, runningServices: 0, runningContainers: 0, warnings: 0 },
      resources: { cpu: 0, ram: 0, storage: 0, networkIn: '–', networkOut: '–' },
      backupStatus: 'Nicht eingerichtet',
      favorites: [],
      events: [],
      serverStatus: connections.map(({ name }) => ({ name, status: 'warning' })),
      failedServices: []
    };
  });
}
