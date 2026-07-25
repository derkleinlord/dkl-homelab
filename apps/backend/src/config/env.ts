import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { z } from 'zod';

config({ path: resolve(fileURLToPath(new URL('../../../../.env', import.meta.url))) });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  DB_HOST: z.string().min(1).default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_USER: z.string().min(1).default('dkl_homelab'),
  DB_PASSWORD: z.string().default(''),
  DB_DATABASE: z.string().regex(/^[a-zA-Z0-9_]+$/).default('dkl_homelab'),
  DB_CONNECTION_LIMIT: z.coerce.number().int().positive().default(10),
  SESSION_SECRET: z.string().min(32).default('dev-session-secret-change-before-production'),
  TOKEN_ENCRYPTION_KEY: z.string().optional(),
  FRONTEND_ORIGIN: z.string().url().default('http://localhost:5173'),
  MYSPEED_URL: z.preprocess((value) => value === '' ? undefined : value, z.string().url().optional()),
  MYSPEED_PASSWORD: z.string().optional()
});

export const env = envSchema.parse(process.env);
