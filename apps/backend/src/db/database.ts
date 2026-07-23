import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { env } from '../config/env.js';
import { schema } from './schema.js';

mkdirSync(dirname(env.DATABASE_URL), { recursive: true });
export const db = new Database(env.DATABASE_URL);
db.pragma('journal_mode = WAL');
db.exec(schema);
