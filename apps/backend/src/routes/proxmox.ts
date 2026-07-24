import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { encryptSecret } from '../services/security.js';

const connectionSchema = z.object({ name: z.string().min(2), apiUrl: z.string().url(), username: z.string().min(1), tokenId: z.string().min(1), tokenSecret: z.string().min(1) });
const actionSchema = z.object({ node: z.string(), type: z.enum(['vm','lxc']), id: z.number(), action: z.enum(['start','stop','restart']) });

export async function proxmoxRoutes(app: FastifyInstance) {
  app.get('/proxmox/connections', { preHandler: requireAuth('admin') }, async () => {
    const [connections] = await getDb().query(
      'SELECT id, name, api_url as apiUrl, username, token_id as tokenId, created_at as createdAt FROM proxmox_connections'
    );
    return { connections };
  });

  app.post('/proxmox/connections', { preHandler: requireAuth('admin') }, async (request) => {
    const body = connectionSchema.parse(request.body);
    const id = randomUUID();
    await getDb().execute(
      'INSERT INTO proxmox_connections (id, name, api_url, username, token_id, encrypted_token) VALUES (?, ?, ?, ?, ?, ?)',
      [id, body.name, body.apiUrl, body.username, body.tokenId, encryptSecret(body.tokenSecret)]
    );
    return { id, name: body.name, apiUrl: body.apiUrl, username: body.username, tokenId: body.tokenId };
  });

  app.get('/proxmox/resources', { preHandler: requireAuth() }, async () => ({
    nodes: [{ name: 'pve01', status: 'online', cpu: 38, ram: 61 }],
    vms: [{ id: 101, name: 'home-assistant', node: 'pve01', status: 'running', cpu: 12, ram: 44 }, { id: 102, name: 'nextcloud', node: 'pve01', status: 'stopped', cpu: 0, ram: 0 }],
    lxcs: [{ id: 201, name: 'nginx-proxy-manager', node: 'pve01', status: 'running', cpu: 8, ram: 35 }]
  }));

  app.post('/proxmox/actions', { preHandler: requireAuth('operate') }, async (request) => {
    const body = actionSchema.parse(request.body);
    await getDb().execute(
      'INSERT INTO activity_logs (id, user_id, action, target_system, result) VALUES (?, ?, ?, ?, ?)',
      [randomUUID(), request.session.get('user')?.id ?? null, body.action, `proxmox:${body.node}:${body.type}:${body.id}`, 'mocked']
    );
    return { ok: true, message: 'Aktion wurde als Mock ausgeführt; REST-Anbindung folgt im nächsten Schritt.' };
  });
}
