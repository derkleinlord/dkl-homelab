import type { FastifyInstance } from 'fastify';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';

type MySpeedTest = {
  id?: number;
  ping?: number;
  jitter?: number | null;
  download?: number;
  upload?: number;
  created?: string;
  serverName?: string | null;
  error?: string;
};

type MySpeedResult = {
  configured: boolean;
  url?: string;
  latest?: {
    id?: number;
    ping: number;
    jitter: number | null;
    download: number;
    upload: number;
    created: string;
    serverName?: string;
  };
  error?: string;
};

let cache: { expiresAt: number; value: MySpeedResult } | undefined;

function apiUrl(baseUrl: string) {
  return `${baseUrl.replace(/\/+$/, '')}/api/speedtests?limit=1`;
}

function validNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export async function mySpeedRoutes(app: FastifyInstance) {
  app.get('/myspeed/latest', { preHandler: requireAuth() }, async (): Promise<MySpeedResult> => {
    if (!env.MYSPEED_URL) return { configured: false };
    if (cache && cache.expiresAt > Date.now()) return cache.value;

    let value: MySpeedResult;
    try {
      const headers = env.MYSPEED_PASSWORD ? { password: env.MYSPEED_PASSWORD } : undefined;
      const response = await fetch(apiUrl(env.MYSPEED_URL), {
        headers,
        signal: AbortSignal.timeout(5_000)
      });
      if (!response.ok) throw new Error(response.status === 401 ? 'MySpeed-Passwort ist nicht korrekt.' : `MySpeed antwortet mit HTTP ${response.status}.`);

      const tests = await response.json() as unknown;
      const latest = Array.isArray(tests) ? tests[0] as MySpeedTest | undefined : undefined;
      if (!latest) {
        value = { configured: true, url: env.MYSPEED_URL, error: 'MySpeed hat noch keinen Speedtest gespeichert.' };
      } else if (latest.error) {
        value = { configured: true, url: env.MYSPEED_URL, error: `Der letzte Speedtest ist fehlgeschlagen: ${latest.error}` };
      } else if (!validNumber(latest.download) || !validNumber(latest.upload) || !validNumber(latest.ping) || typeof latest.created !== 'string') {
        value = { configured: true, url: env.MYSPEED_URL, error: 'MySpeed hat ein unbekanntes Datenformat geliefert.' };
      } else {
        value = {
          configured: true,
          url: env.MYSPEED_URL,
          latest: {
            id: latest.id,
            download: latest.download,
            upload: latest.upload,
            ping: latest.ping,
            jitter: validNumber(latest.jitter) ? latest.jitter : null,
            created: latest.created,
            serverName: latest.serverName ?? undefined
          }
        };
      }
    } catch (error) {
      value = {
        configured: true,
        url: env.MYSPEED_URL,
        error: error instanceof Error ? `MySpeed nicht erreichbar: ${error.message}` : 'MySpeed ist nicht erreichbar.'
      };
    }

    cache = { expiresAt: Date.now() + 30_000, value };
    return value;
  });
}
