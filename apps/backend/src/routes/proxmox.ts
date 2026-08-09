import { randomUUID } from 'node:crypto';
import { request as httpsRequest } from 'node:https';
import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import WebSocket, { type RawData } from 'ws';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { decryptSecret, encryptSecret } from '../services/security.js';

const connectionSchema = z.object({ name: z.string().min(2), apiUrl: z.string().url(), username: z.string().min(1), tokenId: z.string().min(1), tokenSecret: z.string().min(1), consolePassword: z.string().min(1).optional() });
const updateConnectionSchema = connectionSchema.extend({ tokenSecret: z.string().optional(), consolePassword: z.string().optional() });
const connectionParamsSchema = z.object({ id: z.string().uuid() });
const actionSchema = z.object({ node: z.string(), type: z.enum(['vm', 'lxc']), id: z.number(), action: z.enum(['start', 'stop', 'restart']) });
const nodeActionSchema = z.object({ node: z.string(), action: z.literal('reboot') });
const consoleSchema = z.object({ node: z.string(), type: z.enum(['node', 'qemu', 'lxc']), id: z.number().optional() }).refine((value) => value.type === 'node' || value.id !== undefined);
type ConnectionRow = RowDataPacket & { name: string; apiUrl: string; username: string; tokenId: string; encryptedToken: string; encryptedConsolePassword?: string | null };
type ClusterResource = { type: string; node?: string; name?: string; vmid?: number; status?: string; cpu?: number; maxcpu?: number; mem?: number; maxmem?: number; disk?: number; maxdisk?: number };
type ClusterStatus = { type: string; name?: string; ip?: string };
type NodeStatus = {
  cpuinfo?: { model?: string; cpus?: number; cores?: number };
  memory?: { total?: number };
};
type QemuInterface = { name?: string; 'ip-addresses'?: { 'ip-address'?: string }[] };
type LxcInterface = { name?: string; inet?: string; inet6?: string };
type GuestResource = { id: number; name: string; node: string; status: 'running' | 'stopped'; cpu: number; cpuCores?: number; ram: number; ramUsedBytes?: number; ramBytes?: number; ips: string[]; consoleUrl: string };
type ConsoleSession = { userId: string; upstreamUrl: string; cookie: string; user: string; ticket: string; terminal: boolean; expiresAt: number };
const consoleSessions = new Map<string, ConsoleSession>();

const percent = (value = 0) => Math.round(value * 1000) / 10;
const memoryPercent = (mem = 0, maxmem = 0) => maxmem > 0 ? Math.round((mem / maxmem) * 1000) / 10 : 0;
const usableIps = (ips: (string | undefined)[]) => [...new Set(ips
  .filter((ip): ip is string => Boolean(ip))
  .map((ip) => ip.split('/')[0])
  .filter((ip) => ip !== '127.0.0.1' && ip !== '::1' && !ip.startsWith('fe80:'))
)];

function proxmoxConsoleUrl(connection: ConnectionRow, kind: 'shell' | 'qemu' | 'lxc', node: string, id?: number, name?: string) {
  const url = new URL(connection.apiUrl.replace(/\/+$/, '').replace(/\/api2\/json$/, ''));
  url.pathname = '/';
  url.search = '';
  url.searchParams.set('console', kind === 'qemu' ? 'kvm' : kind);
  url.searchParams.set(kind === 'qemu' ? 'novnc' : 'xtermjs', '1');
  url.searchParams.set('node', node);
  if (id !== undefined) url.searchParams.set('vmid', String(id));
  if (name) url.searchParams.set('vmname', name);
  url.searchParams.set('cmd', '');
  return url.toString();
}

function proxmoxRequest<T>(connection: ConnectionRow, path: string, method: 'GET' | 'POST' = 'GET', form?: URLSearchParams, useToken = true, extraHeaders: Record<string, string> = {}): Promise<T> {
  const baseUrl = connection.apiUrl.replace(/\/+$/, '').replace(/\/api2\/json$/, '');
  const url = new URL(`${baseUrl}/api2/json${path}`);
  const tokenName = connection.tokenId.includes('!') ? connection.tokenId : `${connection.username}!${connection.tokenId}`;
  return new Promise((resolve, reject) => {
    const payload = form?.toString();
    const req = httpsRequest(url, {
      method,
      headers: {
        ...(useToken ? { Authorization: `PVEAPIToken=${tokenName}=${decryptSecret(connection.encryptedToken)}` } : {}),
        ...extraHeaders,
        ...(payload ? { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(payload) } : {})
      },
      rejectUnauthorized: false,
      timeout: 10_000
    }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { body += chunk; });
      response.on('end', () => {
        if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
          reject(new Error(`Proxmox antwortet mit HTTP ${response.statusCode ?? 'unbekannt'}.`));
          return;
        }
        try { resolve((JSON.parse(body) as { data: T }).data); }
        catch { reject(new Error('Proxmox hat keine gültige JSON-Antwort geliefert.')); }
      });
    });
    req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung beim Verbindungsaufbau.')));
    req.on('error', reject);
    req.end(payload);
  });
}

function loadConnections() {
  return getDb().query<ConnectionRow[]>(
    `SELECT name, api_url AS apiUrl, username, token_id AS tokenId, encrypted_token AS encryptedToken,
            encrypted_console_password AS encryptedConsolePassword
     FROM proxmox_connections ORDER BY created_at`
  );
}

export async function proxmoxRoutes(app: FastifyInstance) {
  app.get('/proxmox/connections', { preHandler: requireAuth('admin') }, async () => {
    const [connections] = await getDb().query(
      'SELECT id, name, api_url as apiUrl, username, token_id as tokenId, encrypted_console_password IS NOT NULL as hasConsolePassword, created_at as createdAt FROM proxmox_connections'
    );
    return { connections };
  });

  app.post('/proxmox/connections', { preHandler: requireAuth('admin') }, async (request) => {
    const body = connectionSchema.parse(request.body);
    const id = randomUUID();
    await getDb().execute(
      'INSERT INTO proxmox_connections (id, name, api_url, username, token_id, encrypted_token, encrypted_console_password) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, body.name, body.apiUrl, body.username, body.tokenId, encryptSecret(body.tokenSecret), body.consolePassword ? encryptSecret(body.consolePassword) : null]
    );
    return { id, name: body.name, apiUrl: body.apiUrl, username: body.username, tokenId: body.tokenId };
  });

  app.put('/proxmox/connections/:id', { preHandler: requireAuth('admin') }, async (request, reply) => {
    const { id } = connectionParamsSchema.parse(request.params);
    const body = updateConnectionSchema.parse(request.body);
    const values: string[] = [body.name, body.apiUrl, body.username, body.tokenId];
    let sql = 'UPDATE proxmox_connections SET name = ?, api_url = ?, username = ?, token_id = ?';
    if (body.tokenSecret) {
      sql += ', encrypted_token = ?';
      values.push(encryptSecret(body.tokenSecret));
    }
    if (body.consolePassword) {
      sql += ', encrypted_console_password = ?';
      values.push(encryptSecret(body.consolePassword));
    }
    sql += ' WHERE id = ?';
    values.push(id);
    const [result] = await getDb().execute(sql, values);
    if (!('affectedRows' in result) || result.affectedRows === 0) {
      return reply.code(404).send({ message: 'Proxmox-Verbindung wurde nicht gefunden.' });
    }
    return { id, name: body.name, apiUrl: body.apiUrl, username: body.username, tokenId: body.tokenId };
  });

  app.get('/proxmox/resources', { preHandler: requireAuth() }, async () => {
    const [connections] = await loadConnections();
    const nodes: { name: string; ip?: string; status: 'online' | 'offline'; cpu: number; ram: number; storage: number; cpuModel?: string; cpuCores?: number; ramUsedBytes?: number; ramBytes?: number; storageUsedBytes?: number; storageBytes?: number; shellUrl?: string }[] = [];
    const vms: GuestResource[] = [];
    const lxcs: typeof vms = [];
    const errors: { connection: string; message: string }[] = [];
    await Promise.all(connections.map(async (connection) => {
      try {
        const resources = await proxmoxRequest<ClusterResource[]>(connection, '/cluster/resources');
        const clusterStatus = await proxmoxRequest<ClusterStatus[]>(connection, '/cluster/status').catch(() => []);
        const nodeIps = new Map(clusterStatus.filter((item) => item.type === 'node').map((item) => [item.name, item.ip]));
        const connectionGuests: { type: 'qemu' | 'lxc'; guest: GuestResource }[] = [];
        const connectionNodes: { name: string; index: number }[] = [];
        for (const resource of resources) {
          if (resource.type === 'node') {
            const name = resource.node ?? resource.name ?? connection.name;
            nodes.push({ name, ip: nodeIps.get(name), status: resource.status === 'online' ? 'online' : 'offline', cpu: percent(resource.cpu), ram: memoryPercent(resource.mem, resource.maxmem), storage: memoryPercent(resource.disk, resource.maxdisk), ramUsedBytes: resource.mem, ramBytes: resource.maxmem, storageUsedBytes: resource.disk, storageBytes: resource.maxdisk, shellUrl: proxmoxConsoleUrl(connection, 'shell', name) });
            connectionNodes.push({ name, index: nodes.length - 1 });
          } else if ((resource.type === 'qemu' || resource.type === 'lxc') && resource.vmid !== undefined) {
            const name = resource.name || `${resource.type}-${resource.vmid}`;
            const node = resource.node ?? connection.name;
            const item: GuestResource = { id: resource.vmid, name, node, status: resource.status === 'running' ? 'running' : 'stopped', cpu: percent(resource.cpu), cpuCores: resource.maxcpu, ram: memoryPercent(resource.mem, resource.maxmem), ramUsedBytes: resource.mem, ramBytes: resource.maxmem, ips: [], consoleUrl: proxmoxConsoleUrl(connection, resource.type, node, resource.vmid, name) };
            (resource.type === 'qemu' ? vms : lxcs).push(item);
            connectionGuests.push({ type: resource.type, guest: item });
          }
        }
        await Promise.all(connectionNodes.map(async ({ name, index }) => {
          if (nodes[index].status !== 'online') return;
          try {
            const status = await proxmoxRequest<NodeStatus>(connection, `/nodes/${encodeURIComponent(name)}/status`);
            nodes[index].cpuModel = status.cpuinfo?.model;
            nodes[index].cpuCores = status.cpuinfo?.cpus ?? status.cpuinfo?.cores;
            nodes[index].ramBytes = status.memory?.total;
          } catch {
            // Fehlende Status-Rechte dürfen die übrige Proxmox-Übersicht nicht blockieren.
          }
        }));
        await Promise.all(connectionGuests.map(async ({ type, guest }) => {
          if (guest.status !== 'running') return;
          try {
            if (type === 'qemu') {
              const response = await proxmoxRequest<QemuInterface[] | { result?: QemuInterface[] }>(
                connection,
                `/nodes/${encodeURIComponent(guest.node)}/qemu/${guest.id}/agent/network-get-interfaces`
              );
              const interfaces = Array.isArray(response) ? response : response.result ?? [];
              guest.ips = usableIps(interfaces.flatMap((network) => network['ip-addresses']?.map((address) => address['ip-address']) ?? []));
            } else {
              const interfaces = await proxmoxRequest<LxcInterface[]>(
                connection,
                `/nodes/${encodeURIComponent(guest.node)}/lxc/${guest.id}/interfaces`
              );
              guest.ips = usableIps(interfaces.flatMap((network) => [network.inet, network.inet6]));
            }
          } catch {
            // Ein fehlender Guest Agent oder gestoppter Gast darf die Übersicht nicht blockieren.
          }
        }));
      } catch (error) {
        nodes.push({ name: connection.name, status: 'offline', cpu: 0, ram: 0, storage: 0 });
        errors.push({ connection: connection.name, message: error instanceof Error ? error.message : 'Verbindung fehlgeschlagen.' });
      }
    }));
    nodes.sort((left, right) => left.name.localeCompare(right.name, 'de', { numeric: true }));
    vms.sort((left, right) => left.node.localeCompare(right.node, 'de', { numeric: true }) || left.id - right.id);
    lxcs.sort((left, right) => left.node.localeCompare(right.node, 'de', { numeric: true }) || left.id - right.id);
    return { nodes, vms, lxcs, errors };
  });

  app.post('/proxmox/actions', { preHandler: requireAuth('operate') }, async (request) => {
    const body = actionSchema.parse(request.body);
    const target = `proxmox:${body.node}:${body.type}:${body.id}`;
    const [connections] = await loadConnections();
    let matchingConnection: ConnectionRow | undefined;

    for (const connection of connections) {
      try {
        const resources = await proxmoxRequest<ClusterResource[]>(connection, '/cluster/resources');
        if (resources.some((resource) => resource.type === 'node' && resource.node === body.node)) {
          matchingConnection = connection;
          break;
        }
      } catch {
        // Nicht erreichbare Verbindungen überspringen.
      }
    }

    if (!matchingConnection) {
      const message = 'Keine passende Proxmox-Verbindung für diesen Node gefunden.';
      await getDb().execute(
        'INSERT INTO activity_logs (id, user_id, action, target_system, result, error_message) VALUES (?, ?, ?, ?, ?, ?)',
        [randomUUID(), request.session.get('user')?.id ?? null, body.action, target, 'failed', message]
      );
      throw new Error(message);
    }

    const resourceType = body.type === 'vm' ? 'qemu' : 'lxc';
    const proxmoxAction = body.action === 'restart' ? 'reboot' : body.action;
    try {
      await proxmoxRequest<string>(
        matchingConnection,
        `/nodes/${encodeURIComponent(body.node)}/${resourceType}/${body.id}/status/${proxmoxAction}`,
        'POST'
      );
      await getDb().execute(
        'INSERT INTO activity_logs (id, user_id, action, target_system, result) VALUES (?, ?, ?, ?, ?)',
        [randomUUID(), request.session.get('user')?.id ?? null, body.action, target, 'success']
      );
      return { ok: true, message: `${body.id}: Aktion „${body.action}“ wurde an Proxmox gesendet.` };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Proxmox-Aktion fehlgeschlagen.';
      await getDb().execute(
        'INSERT INTO activity_logs (id, user_id, action, target_system, result, error_message) VALUES (?, ?, ?, ?, ?, ?)',
        [randomUUID(), request.session.get('user')?.id ?? null, body.action, target, 'failed', message]
      );
      throw new Error(message);
    }
  });

  app.post('/proxmox/node-actions', { preHandler: requireAuth('operate') }, async (request) => {
    const body = nodeActionSchema.parse(request.body);
    const target = `proxmox:${body.node}`;
    const [connections] = await loadConnections();
    let matchingConnection: ConnectionRow | undefined;

    for (const connection of connections) {
      try {
        const resources = await proxmoxRequest<ClusterResource[]>(connection, '/cluster/resources');
        if (resources.some((resource) => resource.type === 'node' && resource.node === body.node)) {
          matchingConnection = connection;
          break;
        }
      } catch {
        // Nicht erreichbare Verbindungen überspringen.
      }
    }

    if (!matchingConnection) throw new Error('Keine passende Proxmox-Verbindung für diesen Node gefunden.');

    try {
      await proxmoxRequest<unknown>(
        matchingConnection,
        `/nodes/${encodeURIComponent(body.node)}/status`,
        'POST',
        new URLSearchParams({ command: 'reboot' })
      );
      await getDb().execute(
        'INSERT INTO activity_logs (id, user_id, action, target_system, result) VALUES (?, ?, ?, ?, ?)',
        [randomUUID(), request.session.get('user')?.id ?? null, body.action, target, 'success']
      );
      return { ok: true, message: `${body.node}: Neustart wurde an Proxmox gesendet.` };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Node-Neustart fehlgeschlagen.';
      await getDb().execute(
        'INSERT INTO activity_logs (id, user_id, action, target_system, result, error_message) VALUES (?, ?, ?, ?, ?, ?)',
        [randomUUID(), request.session.get('user')?.id ?? null, body.action, target, 'failed', message]
      );
      throw new Error(message);
    }
  });

  app.post('/proxmox/console-sessions', { preHandler: requireAuth('operate') }, async (request) => {
    const target = consoleSchema.parse(request.body);
    const [connections] = await loadConnections();
    let connection: ConnectionRow | undefined;
    for (const candidate of connections) {
      try {
        const resources = await proxmoxRequest<ClusterResource[]>(candidate, '/cluster/resources');
        if (resources.some((resource) => resource.type === 'node' && resource.node === target.node)) { connection = candidate; break; }
      } catch { /* Nächste Verbindung prüfen. */ }
    }
    if (!connection) throw new Error('Keine passende Proxmox-Verbindung gefunden.');
    if (!connection.encryptedConsolePassword) throw new Error('In den Einstellungen fehlt das Konsolen-Passwort.');

    const auth = await proxmoxRequest<{ ticket: string; CSRFPreventionToken: string; username: string }>(
      connection,
      '/access/ticket',
      'POST',
      new URLSearchParams({ username: connection.username, password: decryptSecret(connection.encryptedConsolePassword) }),
      false
    );
    const cookie = `PVEAuthCookie=${encodeURIComponent(auth.ticket)}`;
    const base = connection.apiUrl.replace(/\/+$/, '').replace(/\/api2\/json$/, '');
    const resourcePath = target.type === 'node'
      ? `/nodes/${encodeURIComponent(target.node)}`
      : `/nodes/${encodeURIComponent(target.node)}/${target.type}/${target.id}`;
    const terminal = target.type !== 'qemu';
    const proxy = await proxmoxRequest<{ ticket: string; port: string | number; user?: string }>(
      connection,
      `${resourcePath}/${terminal ? 'termproxy' : 'vncproxy'}`,
      'POST',
      terminal ? new URLSearchParams() : new URLSearchParams({ websocket: '1' }),
      false,
      { Cookie: cookie, CSRFPreventionToken: auth.CSRFPreventionToken, Referer: `${base}/?console=${target.type === 'node' ? 'shell' : target.type === 'qemu' ? 'kvm' : 'lxc'}&xtermjs=1&node=${target.node}` }
    );
    const upstream = new URL(`${base.replace(/^http/, 'ws')}/api2/json${resourcePath}/vncwebsocket`);
    upstream.searchParams.set('port', String(proxy.port));
    upstream.searchParams.set('vncticket', proxy.ticket);
    const sessionId = randomUUID();
    consoleSessions.set(sessionId, { userId: request.session.get('user')!.id, upstreamUrl: upstream.toString(), cookie, user: proxy.user ?? auth.username, ticket: proxy.ticket, terminal, expiresAt: Date.now() + 30_000 });
    return {
      websocketPath: `/api/proxmox/console/${sessionId}`,
      mode: terminal ? 'terminal' : 'vnc',
      vncPassword: terminal ? undefined : proxy.ticket
    };
  });

  app.get('/proxmox/console/:sessionId', { websocket: true, preValidation: requireAuth('operate') }, (socket, request) => {
    const sessionId = z.object({ sessionId: z.string().uuid() }).parse(request.params).sessionId;
    const session = consoleSessions.get(sessionId);
    consoleSessions.delete(sessionId);
    if (!session || session.expiresAt < Date.now() || session.userId !== request.session.get('user')?.id) {
      socket.close(1008, 'Konsolensitzung ist ungültig oder abgelaufen.');
      return;
    }
    const upstream = new WebSocket(session.upstreamUrl, 'binary', { rejectUnauthorized: false, headers: { Cookie: session.cookie } });
    const pendingMessages: Array<{ data: RawData; binary: boolean }> = [];
    let pendingBytes = 0;
    let upstreamReady = !session.terminal;
    const flushPendingMessages = () => {
      for (const message of pendingMessages) upstream.send(message.data, { binary: message.binary });
      pendingMessages.length = 0;
      pendingBytes = 0;
    };
    upstream.on('open', () => {
      if (session.terminal) {
        upstream.send(`${session.user}:${session.ticket}\n`);
      } else {
        flushPendingMessages();
      }
    });
    upstream.on('message', (data, binary) => {
      if (!upstreamReady) {
        const handshakeData = Array.isArray(data)
          ? Buffer.concat(data)
          : data instanceof ArrayBuffer
            ? Buffer.from(new Uint8Array(data))
            : data;
        if (handshakeData.subarray(0, 2).toString() === 'OK') {
          upstreamReady = true;
          flushPendingMessages();
          const terminalData = handshakeData.subarray(2).toString().replace(/^\r?\n/, '');
          if (!terminalData) return;
          if (socket.readyState === WebSocket.OPEN) socket.send(terminalData);
          return;
        }
      }
      if (socket.readyState === WebSocket.OPEN) socket.send(data, { binary });
    });
    socket.on('message', (data, binary) => {
      if (upstream.readyState === WebSocket.OPEN && upstreamReady) {
        upstream.send(data, { binary });
      } else {
        const messageBytes = Array.isArray(data)
          ? data.reduce((total, part) => total + part.byteLength, 0)
          : data.byteLength;
        if (upstream.readyState === WebSocket.CLOSING || upstream.readyState === WebSocket.CLOSED || pendingBytes + messageBytes > 1024 * 1024) return;
        pendingMessages.push({ data, binary });
        pendingBytes += messageBytes;
      }
    });
    upstream.on('close', (code, reason) => socket.close(code || 1000, reason.toString()));
    upstream.on('error', () => socket.close(1011, 'Proxmox-Konsole konnte nicht verbunden werden.'));
    socket.on('close', () => upstream.close());
  });
}
