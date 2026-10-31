import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { decryptSecret, encryptSecret } from '../services/security.js';

const connectionSchema = z.object({ name: z.string().min(2), apiUrl: z.string().url(), token: z.string().min(1) });
const updateSchema = connectionSchema.extend({ token: z.string().optional() });
const idSchema = z.object({ id: z.string().uuid() });
const actionSchema = z.object({ connectionId: z.string().uuid(), entityId: z.string().regex(/^[a-z_]+\.[a-z0-9_]+$/), action: z.enum(['turn_on', 'turn_off', 'toggle']) });
type Connection = RowDataPacket & { id: string; name: string; apiUrl: string; encryptedToken: string };
type HaState = { entity_id: string; state: string; attributes?: Record<string, unknown>; last_changed?: string };

async function connections() {
  return getDb().query<Connection[]>('SELECT id, name, api_url AS apiUrl, encrypted_token AS encryptedToken FROM home_assistant_connections ORDER BY created_at');
}

async function haRequest<T>(connection: Connection, path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${connection.apiUrl.replace(/\/+$/, '')}/api${path}`, {
    ...init,
    signal: AbortSignal.timeout(10_000),
    headers: { Authorization: `Bearer ${decryptSecret(connection.encryptedToken)}`, 'Content-Type': 'application/json', ...init.headers }
  });
  if (!response.ok) throw new Error(`Home Assistant antwortet mit HTTP ${response.status}.`);
  return response.json() as Promise<T>;
}

export async function homeAssistantRoutes(app: FastifyInstance) {
  app.get('/home-assistant/connections', { preHandler: requireAuth('admin') }, async () => {
    const [rows] = await getDb().query('SELECT id, name, api_url AS apiUrl, created_at AS createdAt FROM home_assistant_connections ORDER BY created_at');
    return { connections: rows };
  });

  app.post('/home-assistant/connections', { preHandler: requireAuth('admin') }, async (request) => {
    const body = connectionSchema.parse(request.body);
    const id = randomUUID();
    await getDb().execute('INSERT INTO home_assistant_connections (id, name, api_url, encrypted_token) VALUES (?, ?, ?, ?)', [id, body.name, body.apiUrl, encryptSecret(body.token)]);
    return { id, name: body.name, apiUrl: body.apiUrl };
  });

  app.put('/home-assistant/connections/:id', { preHandler: requireAuth('admin') }, async (request, reply) => {
    const { id } = idSchema.parse(request.params);
    const body = updateSchema.parse(request.body);
    const values = [body.name, body.apiUrl];
    let sql = 'UPDATE home_assistant_connections SET name = ?, api_url = ?';
    if (body.token) { sql += ', encrypted_token = ?'; values.push(encryptSecret(body.token)); }
    sql += ' WHERE id = ?'; values.push(id);
    const [result] = await getDb().execute(sql, values);
    if (!('affectedRows' in result) || result.affectedRows === 0) return reply.code(404).send({ message: 'Home-Assistant-Verbindung wurde nicht gefunden.' });
    return { id, name: body.name, apiUrl: body.apiUrl };
  });

  app.get('/home-assistant/entities', { preHandler: requireAuth() }, async () => {
    const [rows] = await connections();
    const systems = await Promise.all(rows.map(async (connection) => {
      try {
        const states = await haRequest<HaState[]>(connection, '/states');
        const entities = states.filter((item) => ['light', 'switch', 'cover', 'climate', 'sensor', 'binary_sensor', 'scene', 'script', 'automation'].includes(item.entity_id.split('.')[0]));
        return { id: connection.id, name: connection.name, url: connection.apiUrl, status: 'online' as const, entities };
      } catch (error) {
        return { id: connection.id, name: connection.name, url: connection.apiUrl, status: 'offline' as const, entities: [], error: error instanceof Error ? error.message : 'Verbindung fehlgeschlagen.' };
      }
    }));
    return { systems };
  });

  app.post('/home-assistant/actions', { preHandler: requireAuth('operate') }, async (request) => {
    const body = actionSchema.parse(request.body);
    const [rows] = await connections();
    const connection = rows.find((item) => item.id === body.connectionId);
    if (!connection) throw new Error('Home-Assistant-Verbindung wurde nicht gefunden.');
    const domain = body.entityId.split('.')[0];
    const service = ['scene', 'script', 'automation'].includes(domain) ? 'turn_on' : body.action;
    await haRequest(connection, `/services/${domain}/${service}`, { method: 'POST', body: JSON.stringify({ entity_id: body.entityId }) });
    await getDb().execute('INSERT INTO activity_logs (id, user_id, action, target_system, result) VALUES (?, ?, ?, ?, ?)', [randomUUID(), request.session.get('user')?.id ?? null, service, `home-assistant:${body.entityId}`, 'success']);
    return { ok: true };
  });
}
