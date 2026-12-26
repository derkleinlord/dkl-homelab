import { randomUUID } from 'node:crypto';
import { posix as path } from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2';
import { Client, type ConnectConfig, type SFTPWrapper } from 'ssh2';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import { decryptSecret, encryptSecret } from '../services/security.js';

const paramsSchema = z.object({ id: z.string().uuid() });
const connectionSchema = z.object({
  name: z.string().trim().min(2).max(255),
  host: z.string().trim().min(1).max(255),
  port: z.coerce.number().int().min(1).max(65535).default(22),
  username: z.string().trim().min(1).max(255),
  authType: z.enum(['password', 'key']),
  password: z.string().optional(),
  privateKey: z.string().optional(),
  passphrase: z.string().optional()
}).superRefine((value, context) => {
  if (value.authType === 'password' && !value.password) context.addIssue({ code: 'custom', path: ['password'], message: 'Ein Passwort ist erforderlich.' });
  if (value.authType === 'key' && !value.privateKey) context.addIssue({ code: 'custom', path: ['privateKey'], message: 'Ein Private Key ist erforderlich.' });
});
const updateSchema = z.object({
  name: z.string().trim().min(2).max(255), host: z.string().trim().min(1).max(255),
  port: z.coerce.number().int().min(1).max(65535), username: z.string().trim().min(1).max(255),
  authType: z.enum(['password', 'key']), password: z.string().optional(),
  privateKey: z.string().optional(), passphrase: z.string().optional()
});
const fileSchema = z.object({ path: z.string().min(1).max(4096) });
const uploadSchema = fileSchema.extend({ content: z.string().max(14_000_000) });
const directorySchema = fileSchema;
const renameSchema = z.object({ from: z.string().min(1).max(4096), to: z.string().min(1).max(4096) });
const terminalSchema = z.object({ cols: z.number().int().min(20).max(500).default(100), rows: z.number().int().min(5).max(200).default(30) });

type ServerRow = RowDataPacket & {
  id: string; name: string; host: string; port: number; username: string; authType: 'password' | 'key';
  encryptedPassword: string | null; encryptedPrivateKey: string | null; encryptedPassphrase: string | null;
};
type TerminalSession = { serverId: string; userId: string; cols: number; rows: number; expiresAt: number };
const terminalSessions = new Map<string, TerminalSession>();
const MAX_FILE_BYTES = 10 * 1024 * 1024;

async function loadServer(id: string) {
  const [rows] = await getDb().query<ServerRow[]>(
    `SELECT id, name, host, port, username, auth_type AS authType, encrypted_password AS encryptedPassword,
      encrypted_private_key AS encryptedPrivateKey, encrypted_passphrase AS encryptedPassphrase
     FROM ssh_servers WHERE id = ?`, [id]);
  if (!rows[0]) throw Object.assign(new Error('Server wurde nicht gefunden.'), { statusCode: 404 });
  return rows[0];
}

function connectConfig(server: ServerRow): ConnectConfig {
  return {
    host: server.host, port: server.port, username: server.username, readyTimeout: 10_000,
    keepaliveInterval: 15_000,
    ...(server.authType === 'password'
      ? { password: server.encryptedPassword ? decryptSecret(server.encryptedPassword) : '' }
      : {
          privateKey: server.encryptedPrivateKey ? decryptSecret(server.encryptedPrivateKey) : '',
          ...(server.encryptedPassphrase ? { passphrase: decryptSecret(server.encryptedPassphrase) } : {})
        })
  };
}

function withClient<T>(server: ServerRow, action: (client: Client) => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const client = new Client();
    let finished = false;
    client.once('ready', async () => {
      try { const result = await action(client); finished = true; client.end(); resolve(result); }
      catch (error) { finished = true; client.end(); reject(error); }
    });
    client.once('error', (error) => {
      if (!finished) { finished = true; client.end(); reject(new Error(`SSH-Verbindung fehlgeschlagen: ${error.message}`)); }
    });
    client.connect(connectConfig(server));
  });
}

function getSftp(client: Client): Promise<SFTPWrapper> {
  return new Promise((resolve, reject) => client.sftp((error, sftp) => error ? reject(error) : resolve(sftp)));
}
function listDirectory(sftp: SFTPWrapper, target: string): Promise<unknown[]> {
  return new Promise((resolve, reject) => sftp.readdir(target, (error, entries) => {
    if (error) return reject(error);
    resolve(entries.filter((entry) => entry.filename !== '.' && entry.filename !== '..').map((entry) => ({
      name: entry.filename, path: path.join(target, entry.filename), type: entry.attrs.isDirectory() ? 'directory' : entry.attrs.isSymbolicLink() ? 'link' : 'file',
      size: entry.attrs.size, modifiedAt: new Date(entry.attrs.mtime * 1000).toISOString(), permissions: (entry.attrs.mode & 0o777).toString(8).padStart(3, '0')
    })).sort((a: any, b: any) => a.name.localeCompare(b.name, 'de', { numeric: true, sensitivity: 'base' })));
  }));
}
function sftpCall(action: (callback: (error?: Error | null) => void) => void) {
  return new Promise<void>((resolve, reject) => action((error) => error ? reject(error) : resolve()));
}
async function ensureDirectory(sftp: SFTPWrapper, target: string) {
  const parts = target.split('/').filter(Boolean);
  let current = target.startsWith('/') ? '/' : '.';
  for (const part of parts) {
    current = path.join(current, part);
    await new Promise<void>((resolve, reject) => sftp.stat(current, (error, attrs) => {
      if (!error) return attrs.isDirectory() ? resolve() : reject(new Error(`${current} ist kein Ordner.`));
      sftp.mkdir(current, (mkdirError) => mkdirError ? reject(mkdirError) : resolve());
    }));
  }
}

export async function serverRoutes(app: FastifyInstance) {
  app.get('/servers', { preHandler: requireAuth() }, async () => {
    const [servers] = await getDb().query(
      `SELECT id, name, host, port, username, auth_type AS authType,
       encrypted_password IS NOT NULL AS hasPassword, encrypted_private_key IS NOT NULL AS hasPrivateKey,
       created_at AS createdAt FROM ssh_servers ORDER BY name`);
    return { servers };
  });

  app.post('/servers', { preHandler: requireAuth('admin') }, async (request) => {
    const body = connectionSchema.parse(request.body);
    const id = randomUUID();
    await getDb().execute(
      `INSERT INTO ssh_servers (id, name, host, port, username, auth_type, encrypted_password, encrypted_private_key, encrypted_passphrase)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, body.name, body.host, body.port, body.username, body.authType,
       body.authType === 'password' ? encryptSecret(body.password!) : null,
       body.authType === 'key' ? encryptSecret(body.privateKey!) : null,
       body.authType === 'key' && body.passphrase ? encryptSecret(body.passphrase) : null]);
    return { id };
  });

  app.put('/servers/:id', { preHandler: requireAuth('admin') }, async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    const old = await loadServer(id);
    const body = updateSchema.parse(request.body);
    const password = body.authType === 'password' ? (body.password ? encryptSecret(body.password) : old.encryptedPassword) : null;
    const privateKey = body.authType === 'key' ? (body.privateKey ? encryptSecret(body.privateKey) : old.encryptedPrivateKey) : null;
    const passphrase = body.authType === 'key' ? (body.passphrase ? encryptSecret(body.passphrase) : old.encryptedPassphrase) : null;
    if (body.authType === 'password' && !password) return reply.code(400).send({ message: 'Ein Passwort ist erforderlich.' });
    if (body.authType === 'key' && !privateKey) return reply.code(400).send({ message: 'Ein Private Key ist erforderlich.' });
    await getDb().execute(
      `UPDATE ssh_servers SET name = ?, host = ?, port = ?, username = ?, auth_type = ?,
       encrypted_password = ?, encrypted_private_key = ?, encrypted_passphrase = ? WHERE id = ?`,
      [body.name, body.host, body.port, body.username, body.authType, password, privateKey, passphrase, id]);
    return { id };
  });

  app.delete('/servers/:id', { preHandler: requireAuth('admin') }, async (request) => {
    const { id } = paramsSchema.parse(request.params);
    await getDb().execute('DELETE FROM ssh_servers WHERE id = ?', [id]);
    return { ok: true };
  });

  app.post('/servers/:id/test', { preHandler: requireAuth() }, async (request) => {
    const server = await loadServer(paramsSchema.parse(request.params).id);
    const message = await withClient(server, async (client) => new Promise<string>((resolve, reject) =>
      client.exec('printf DKL_SSH_OK', (error, stream) => {
        if (error) return reject(error);
        let output = ''; stream.on('data', (data: Buffer) => { output += data.toString(); });
        stream.on('close', () => output.includes('DKL_SSH_OK') ? resolve('Verbindung erfolgreich.') : reject(new Error('Der SSH-Test lieferte keine gültige Antwort.')));
      })));
    return { ok: true, message };
  });

  app.get('/servers/:id/files', { preHandler: requireAuth('operate') }, async (request) => {
    const server = await loadServer(paramsSchema.parse(request.params).id);
    const target = fileSchema.parse(request.query).path;
    return { path: target, entries: await withClient(server, async (client) => listDirectory(await getSftp(client), target)) };
  });

  app.get('/servers/:id/files/download', { preHandler: requireAuth('operate') }, async (request, reply) => {
    const server = await loadServer(paramsSchema.parse(request.params).id);
    const target = fileSchema.parse(request.query).path;
    const content = await withClient(server, async (client) => {
      const sftp = await getSftp(client);
      return new Promise<Buffer>((resolve, reject) => {
        const chunks: Buffer[] = []; let size = 0;
        const stream = sftp.createReadStream(target);
        stream.on('data', (chunk: Buffer) => { size += chunk.length; if (size > MAX_FILE_BYTES) stream.destroy(new Error('Datei ist größer als 10 MB.')); else chunks.push(chunk); });
        stream.on('error', reject); stream.on('end', () => resolve(Buffer.concat(chunks)));
      });
    });
    reply.header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(target))}`);
    return reply.type('application/octet-stream').send(content);
  });

  app.post('/servers/:id/files/upload', { preHandler: requireAuth('operate'), bodyLimit: 15 * 1024 * 1024 }, async (request) => {
    const server = await loadServer(paramsSchema.parse(request.params).id);
    const body = uploadSchema.parse(request.body); const content = Buffer.from(body.content, 'base64');
    if (content.length > MAX_FILE_BYTES) throw Object.assign(new Error('Dateien dürfen höchstens 10 MB groß sein.'), { statusCode: 413 });
    await withClient(server, async (client) => {
      const sftp = await getSftp(client);
      await ensureDirectory(sftp, path.dirname(body.path));
      await new Promise<void>((resolve, reject) => { const stream = sftp.createWriteStream(body.path); stream.on('error', reject); stream.on('close', resolve); stream.end(content); });
    });
    return { ok: true };
  });

  app.post('/servers/:id/files/directory', { preHandler: requireAuth('operate') }, async (request) => {
    const server = await loadServer(paramsSchema.parse(request.params).id); const body = directorySchema.parse(request.body);
    await withClient(server, async (client) => { const sftp = await getSftp(client); await sftpCall((done) => sftp.mkdir(body.path, done)); });
    return { ok: true };
  });
  app.put('/servers/:id/files/rename', { preHandler: requireAuth('operate') }, async (request) => {
    const server = await loadServer(paramsSchema.parse(request.params).id); const body = renameSchema.parse(request.body);
    await withClient(server, async (client) => { const sftp = await getSftp(client); await sftpCall((done) => sftp.rename(body.from, body.to, done)); });
    return { ok: true };
  });
  app.delete('/servers/:id/files', { preHandler: requireAuth('operate') }, async (request) => {
    const server = await loadServer(paramsSchema.parse(request.params).id); const body = fileSchema.parse(request.body);
    await withClient(server, async (client) => {
      const sftp = await getSftp(client);
      await new Promise<void>((resolve, reject) => sftp.stat(body.path, async (error, attrs) => {
        if (error) return reject(error);
        try { await sftpCall((done) => attrs.isDirectory() ? sftp.rmdir(body.path, done) : sftp.unlink(body.path, done)); resolve(); } catch (reason) { reject(reason); }
      }));
    });
    return { ok: true };
  });

  app.post('/servers/:id/terminal-sessions', { preHandler: requireAuth('operate') }, async (request) => {
    const serverId = paramsSchema.parse(request.params).id; await loadServer(serverId);
    const body = terminalSchema.parse(request.body ?? {}); const token = randomUUID();
    terminalSessions.set(token, { serverId, userId: request.session.get('user')!.id, ...body, expiresAt: Date.now() + 30_000 });
    return { websocketPath: `/api/servers/terminal/${token}` };
  });

  app.get('/servers/terminal/:token', { websocket: true }, (socket, request) => {
    const token = z.object({ token: z.string().uuid() }).parse(request.params);
    const session = terminalSessions.get(token.token); terminalSessions.delete(token.token);
    const user = request.session.get('user');
    if (!session || session.expiresAt < Date.now() || !user || session.userId !== user.id) return socket.close(1008, 'Sitzung ist ungültig oder abgelaufen.');
    void loadServer(session.serverId).then((server) => {
      const client = new Client();
      client.on('ready', () => client.shell({ term: 'xterm-256color', cols: session.cols, rows: session.rows }, (error, stream) => {
        if (error) { socket.close(1011, error.message); client.end(); return; }
        stream.on('data', (data: Buffer) => socket.readyState === socket.OPEN && socket.send(data));
        stream.stderr.on('data', (data: Buffer) => socket.readyState === socket.OPEN && socket.send(data));
        stream.on('close', () => { socket.close(); client.end(); });
        socket.on('message', (raw) => {
          try {
            const message = JSON.parse(raw.toString()) as { type?: string; data?: string; cols?: number; rows?: number };
            if (message.type === 'resize' && message.cols && message.rows) stream.setWindow(message.rows, message.cols, 0, 0);
            else if (message.type === 'input' && typeof message.data === 'string') stream.write(message.data);
          } catch { stream.write(raw.toString()); }
        });
        socket.on('close', () => { stream.end(); client.end(); });
      }));
      client.on('error', (error) => socket.close(1011, error.message));
      client.connect(connectConfig(server));
    }).catch((error) => socket.close(1011, error instanceof Error ? error.message : 'Verbindung fehlgeschlagen.'));
  });
}
