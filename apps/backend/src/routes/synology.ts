import { randomUUID } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { decryptSecret, encryptSecret } from '../services/security.js';

const connectionSchema = z.object({ name: z.string().min(2), apiUrl: z.string().url(), username: z.string().min(1), password: z.string().min(1) });
const updateSchema = connectionSchema.extend({ password: z.string().optional() });
const paramsSchema = z.object({ id: z.string().uuid() });
type ConnectionRow = RowDataPacket & { id: string; name: string; apiUrl: string; username: string; encryptedPassword: string };
type DsmResponse<T> = { success: boolean; data?: T; error?: { code?: number } };

function dsmRequest<T>(connection: ConnectionRow, path: string, params: Record<string, string>): Promise<T> {
  const base = connection.apiUrl.replace(/\/+$/, '').replace(/\/webapi.*$/, '');
  const url = new URL(`${base}/webapi/${path}`);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  const request = url.protocol === 'http:' ? httpRequest : httpsRequest;
  return new Promise((resolve, reject) => {
    const req = request(url, {
      method: 'GET',
      timeout: 10_000,
      ...(url.protocol === 'https:' ? { rejectUnauthorized: false } : {})
    }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { body += chunk; });
      response.on('end', () => {
        try {
          const result = JSON.parse(body) as DsmResponse<T>;
          if (!result.success || result.data === undefined) {
            const operation = params.api ? ` bei ${params.api}.${params.method ?? ''}` : '';
            reject(new Error(`DSM-API-Fehler ${result.error?.code ?? response.statusCode ?? 'unbekannt'}${operation}.`));
            return;
          }
          resolve(result.data);
        } catch (error) {
          reject(error instanceof Error && error.message.startsWith('DSM-API') ? error : new Error('Synology DSM hat keine gültige JSON-Antwort geliefert.'));
        }
      });
    });
    req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung beim Verbindungsaufbau zur Synology.')));
    req.on('error', reject);
    req.end();
  });
}

async function withSession<T>(connection: ConnectionRow, action: (sid: string) => Promise<T>) {
  const auth = await dsmRequest<{ sid: string }>(connection, 'auth.cgi', {
    api: 'SYNO.API.Auth', version: '6', method: 'login', account: connection.username,
    passwd: decryptSecret(connection.encryptedPassword), session: 'DKLHomelab', format: 'sid'
  });
  try {
    return await action(auth.sid);
  } finally {
    await dsmRequest(connection, 'auth.cgi', { api: 'SYNO.API.Auth', version: '6', method: 'logout', session: 'DKLHomelab', _sid: auth.sid }).catch(() => undefined);
  }
}

const numberValue = (...values: unknown[]) => {
  const value = values.find((candidate) => Number.isFinite(Number(candidate)));
  return value === undefined ? 0 : Number(value);
};
const percentage = (used: number, total: number) => total > 0 ? Math.round((used / total) * 1000) / 10 : 0;
const healthyStatus = (value: unknown) => {
  const status = String(value ?? '').toLowerCase();
  return !status || ['normal', 'healthy', 'good', 'passed', 'pass', 'no_error', '1'].includes(status);
};

export async function synologyRoutes(app: FastifyInstance) {
  app.get('/synology/connections', { preHandler: requireAuth('admin') }, async () => {
    const [connections] = await getDb().query('SELECT id, name, api_url AS apiUrl, username, created_at AS createdAt FROM synology_connections ORDER BY created_at');
    return { connections };
  });

  app.post('/synology/connections', { preHandler: requireAuth('admin') }, async (request) => {
    const body = connectionSchema.parse(request.body);
    const id = randomUUID();
    await getDb().execute('INSERT INTO synology_connections (id, name, api_url, username, encrypted_password) VALUES (?, ?, ?, ?, ?)',
      [id, body.name, body.apiUrl.replace(/\/+$/, ''), body.username, encryptSecret(body.password)]);
    return { id };
  });

  app.put('/synology/connections/:id', { preHandler: requireAuth('admin') }, async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    const body = updateSchema.parse(request.body);
    const values = [body.name, body.apiUrl.replace(/\/+$/, ''), body.username];
    let sql = 'UPDATE synology_connections SET name = ?, api_url = ?, username = ?';
    if (body.password) { sql += ', encrypted_password = ?'; values.push(encryptSecret(body.password)); }
    sql += ' WHERE id = ?'; values.push(id);
    const [result] = await getDb().execute(sql, values);
    if (!('affectedRows' in result) || result.affectedRows === 0) return reply.code(404).send({ message: 'Synology-Verbindung wurde nicht gefunden.' });
    return { id };
  });

  app.get('/synology/status', { preHandler: requireAuth() }, async () => {
    const [connections] = await getDb().query<ConnectionRow[]>('SELECT id, name, api_url AS apiUrl, username, encrypted_password AS encryptedPassword FROM synology_connections ORDER BY created_at');
    const systems = await Promise.all(connections.map(async (connection) => {
      try {
        return await withSession(connection, async (sid) => {
          const call = <T>(api: string, version = '1', method = 'get', extra: Record<string, string> = {}) =>
            dsmRequest<T>(connection, 'entry.cgi', { api, version, method, _sid: sid, ...extra });
          const [info, utilization, storage] = await Promise.all([
            call<Record<string, unknown>>('SYNO.Core.System', '1', 'info'),
            call<Record<string, any>>('SYNO.Core.System.Utilization', '1', 'get', { type: 'current' }),
            call<Record<string, any>>('SYNO.Storage.CGI.Storage', '1', 'load_info')
          ]);
          const cpu = utilization.cpu ?? {};
          const memory = utilization.memory ?? {};
          const networkItems: any[] = Array.isArray(utilization.network) ? utilization.network : Object.values(utilization.network ?? {});
          const volumes = (storage.volumes ?? storage.volume ?? []).map((volume: any) => {
            const total = numberValue(volume.size?.total, volume.total_size, volume.total);
            const used = numberValue(volume.size?.used, volume.used_size, volume.used);
            return { name: volume.display_name ?? volume.name ?? volume.id ?? 'Volume', status: volume.status ?? 'unknown', total, used, free: Math.max(0, total - used) };
          });
          const pools = (storage.storagePools ?? storage.storage_pools ?? storage.pools ?? []).map((pool: any) => ({
            name: pool.display_name ?? pool.name ?? pool.id ?? 'Speicherpool', status: pool.status ?? 'unknown'
          }));
          const disks = (storage.disks ?? storage.disk ?? []).map((disk: any) => {
            const health = String(disk.status ?? disk.health ?? disk.disk_status ?? 'unknown');
            const smartStatus = String(disk.smart_status ?? disk.smartStatus ?? disk.smart?.status ?? 'unknown');
            return {
              id: String(disk.id ?? disk.disk_id ?? disk.name ?? 'disk'),
              name: String(disk.name ?? disk.disk_name ?? disk.id ?? 'Festplatte'),
              model: String(disk.model ?? disk.model_name ?? ''),
              size: numberValue(disk.size?.total, disk.size_total, disk.total_size, disk.capacity, disk.size) || undefined,
              health,
              smartStatus,
              temperature: numberValue(disk.temp, disk.temperature) || undefined,
              warning: !healthyStatus(health) || !healthyStatus(smartStatus)
            };
          });
          return {
            id: connection.id, name: connection.name, status: 'online' as const, model: String(info.model ?? ''),
            dsmVersion: String(info.version_string ?? info.firmware_ver ?? ''), dsmUrl: connection.apiUrl,
            cpu: numberValue(cpu.user_load, cpu.user, cpu.total_load, cpu.load),
            ram: numberValue(memory.real_usage, memory.usage, percentage(numberValue(memory.used), numberValue(memory.total))),
            networkIn: networkItems.reduce((sum, item) => sum + numberValue(item.rx, item.receive, item.down), 0),
            networkOut: networkItems.reduce((sum, item) => sum + numberValue(item.tx, item.transmit, item.up), 0),
            pools, volumes, disks
          };
        });
      } catch (error) {
        return { id: connection.id, name: connection.name, status: 'offline' as const, dsmUrl: connection.apiUrl, error: error instanceof Error ? error.message : 'Verbindung fehlgeschlagen.', cpu: 0, ram: 0, networkIn: 0, networkOut: 0, pools: [], volumes: [], disks: [] };
      }
    }));
    return { systems };
  });
}
