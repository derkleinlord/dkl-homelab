import mysql, { type Pool, type RowDataPacket } from 'mysql2/promise';
import { env } from '../config/env.js';
import { tables } from './schema.js';

let pool: Pool | undefined;

export function getDb(): Pool {
  if (!pool) throw new Error('Die Datenbank wurde noch nicht initialisiert.');
  return pool;
}

export async function initializeDatabase(): Promise<void> {
  const serverConnection = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD
  });

  try {
    await serverConnection.query(
      `CREATE DATABASE IF NOT EXISTS \`${env.DB_DATABASE}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await serverConnection.end();
  }

  pool = mysql.createPool({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_DATABASE,
    connectionLimit: env.DB_CONNECTION_LIMIT,
    waitForConnections: true,
    charset: 'utf8mb4'
  });

  for (const [tableName, definition] of Object.entries(tables)) {
    await pool.query(definition.create);

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT COLUMN_NAME
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?`,
      [env.DB_DATABASE, tableName]
    );
    const existingColumns = new Set(rows.map((row) => String(row.COLUMN_NAME)));

    for (const [columnName, columnDefinition] of Object.entries(definition.columns)) {
      if (!existingColumns.has(columnName)) {
        await pool.query(
          `ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${columnDefinition}`
        );
      }
    }

    // Ältere Installationen haben noch eine Pflichtspalte "email"; die Anmeldung läuft jetzt über den Benutzernamen.
    if (tableName === 'users' && existingColumns.has('email')) {
      await pool.query('ALTER TABLE `users` MODIFY `email` VARCHAR(320) NULL');
    }

    // Benutzernamen müssen eindeutig sein, auch in Tabellen aus früheren Versionen.
    if (tableName === 'users') {
      const [indexes] = await pool.query<RowDataPacket[]>("SHOW INDEX FROM `users` WHERE Column_name = 'name' AND Non_unique = 0");
      if (indexes.length === 0) await pool.query('ALTER TABLE `users` ADD UNIQUE INDEX `uq_users_name` (`name`)');
    }
  }
}
