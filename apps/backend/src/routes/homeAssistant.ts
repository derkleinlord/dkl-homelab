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
const entityIdSchema = z.string().max(255).regex(/^[a-z_]+\.[a-z0-9_]+$/);
const actionSchema = z.object({ connectionId: z.string().uuid(), entityId: entityIdSchema, action: z.enum(['turn_on', 'turn_off', 'toggle', 'open_cover', 'close_cover']) });
const favoriteSchema = z.object({ connectionId: z.string().uuid(), entityId: entityIdSchema, favorite: z.boolean() });

/** Übersetzt die gewünschte Aktion in den passenden Home-Assistant-Dienst der Domain. */
function serviceFor(domain: string, action: string) {
  const isCoverAction = action === 'open_cover' || action === 'close_cover';
  if ((domain === 'cover') !== isCoverAction) throw Object.assign(new Error('Diese Aktion passt nicht zum Gerät.'), { statusCode: 400 });
  // turn_on würde eine Automation nur aktivieren, nicht ausführen.
  if (domain === 'automation') return 'trigger';
  if (domain === 'scene' || domain === 'script') return 'turn_on';
  return action;
}
type Favorite = RowDataPacket & { connectionId: string; entityId: string };

async function favoritesOf(userId: string) {
  const [rows] = await getDb().execute<Favorite[]>('SELECT connection_id AS connectionId, entity_id AS entityId FROM favorites WHERE user_id = ?', [userId]);
  return rows;
}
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

  app.get('/home-assistant/entities', { preHandler: requireAuth() }, async (request) => {
    const [rows] = await connections();
    const favorites = new Set((await favoritesOf(request.session.get('user')!.id)).map((item) => `${item.connectionId}:${item.entityId}`));
    const systems = await Promise.all(rows.map(async (connection) => {
      try {
        const states = await haRequest<HaState[]>(connection, '/states');
        const entities = states.filter((item) => ['light', 'switch', 'cover', 'climate', 'sensor', 'binary_sensor', 'scene', 'script', 'automation'].includes(item.entity_id.split('.')[0]))
          .map((item) => ({ ...item, favorite: favorites.has(`${connection.id}:${item.entity_id}`) }));
        return { id: connection.id, name: connection.name, url: connection.apiUrl, status: 'online' as const, entities };
      } catch (error) {
        return { id: connection.id, name: connection.name, url: connection.apiUrl, status: 'offline' as const, entities: [], error: error instanceof Error ? error.message : 'Verbindung fehlgeschlagen.' };
      }
    }));
    return { systems };
  });

  app.get('/home-assistant/favorites', { preHandler: requireAuth() }, async (request) => {
    const favorites = await favoritesOf(request.session.get('user')!.id);
    const [rows] = await connections();
    const used = rows.filter((connection) => favorites.some((item) => item.connectionId === connection.id));
    const lists = await Promise.all(used.map(async (connection) => {
      // Ist Home Assistant nicht erreichbar, bleiben die Favoriten als „nicht erreichbar“ sichtbar.
      const states = await haRequest<HaState[]>(connection, '/states').catch(() => [] as HaState[]);
      const byId = new Map(states.map((item) => [item.entity_id, item]));
      return favorites.filter((item) => item.connectionId === connection.id).map((item) => ({
        connectionId: connection.id,
        connectionName: connection.name,
        entity: { ...(byId.get(item.entityId) ?? { entity_id: item.entityId, state: 'unavailable' }), favorite: true }
      }));
    }));
    return { favorites: lists.flat() };
  });

  app.put('/home-assistant/favorites', { preHandler: requireAuth() }, async (request) => {
    const body = favoriteSchema.parse(request.body);
    const values = [request.session.get('user')!.id, body.connectionId, body.entityId];
    if (!body.favorite) {
      await getDb().execute('DELETE FROM favorites WHERE user_id = ? AND connection_id = ? AND entity_id = ?', values);
      return { ok: true };
    }
    const [rows] = await connections();
    if (!rows.some((item) => item.id === body.connectionId)) throw Object.assign(new Error('Home-Assistant-Verbindung wurde nicht gefunden.'), { statusCode: 404 });
    await getDb().execute('INSERT INTO favorites (user_id, connection_id, entity_id) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE entity_id = entity_id', values);
    return { ok: true };
  });

  app.post('/home-assistant/actions', { preHandler: requireAuth('operate') }, async (request) => {
    const body = actionSchema.parse(request.body);
    const [rows] = await connections();
    const connection = rows.find((item) => item.id === body.connectionId);
    if (!connection) throw new Error('Home-Assistant-Verbindung wurde nicht gefunden.');
    const domain = body.entityId.split('.')[0];
    const service = serviceFor(domain, body.action);
    await haRequest(connection, `/services/${domain}/${service}`, { method: 'POST', body: JSON.stringify({ entity_id: body.entityId }) });
    await getDb().execute('INSERT INTO activity_logs (id, user_id, action, target_system, result) VALUES (?, ?, ?, ?, ?)', [randomUUID(), request.session.get('user')?.id ?? null, service, `home-assistant:${body.entityId}`, 'success']);
    return { ok: true };
  });
}
