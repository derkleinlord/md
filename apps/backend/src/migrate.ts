import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { db } from './db';

const migrationDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../infrastructure/database/migrations');
await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
const applied = new Set((await db.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map((row) => row.name));
for (const name of (await readdir(migrationDirectory)).filter((file) => file.endsWith('.sql')).sort()) {
  if (applied.has(name)) continue;
  const sql = await readFile(path.join(migrationDirectory, name), 'utf8');
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('INSERT INTO schema_migrations(name) VALUES($1)', [name]);
    await client.query('COMMIT');
    console.info(`Applied ${name}`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}
await db.end();
