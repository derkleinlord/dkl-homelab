import type { FastifyInstance } from 'fastify';
import { requireAuth } from '../middleware/auth.js';

export async function dashboardRoutes(app: FastifyInstance) {
  app.get('/dashboard', { preHandler: requireAuth() }, async () => ({
    cards: { servers: 3, runningServices: 11, runningContainers: 18, warnings: 2 },
    resources: { cpu: 42, ram: 68, storage: 74, networkIn: '128 Mbit/s', networkOut: '42 Mbit/s' },
    backupStatus: 'Letzter Lauf erfolgreich vor 6 Stunden',
    favorites: ['Proxmox', 'Grafana', 'Ollama'],
    events: ['pve01: VM 101 neu gestartet', 'Backup job nightly erfolgreich', 'Docker host dkl-node meldet hohe RAM-Auslastung'],
    serverStatus: [{ name: 'pve01', status: 'online' }, { name: 'docker01', status: 'online' }, { name: 'nas01', status: 'warning' }],
    failedServices: [{ name: 'Deputyhilfe', server: 'docker01' }]
  }));
}
