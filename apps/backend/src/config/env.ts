import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().default('./data/dkl-homelab.sqlite'),
  SESSION_SECRET: z.string().min(32).default('dev-session-secret-change-before-production'),
  TOKEN_ENCRYPTION_KEY: z.string().optional(),
  FRONTEND_ORIGIN: z.string().url().default('http://localhost:5173')
});

export const env = envSchema.parse(process.env);
