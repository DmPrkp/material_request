/** Создаёт базу ai при необходимости и применяет миграции из drizzle/. */
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client, escapeIdentifier, Pool } from 'pg';

import { logError } from '../common/error-log';
import { databaseUrl } from './config';

async function ensureDatabase(url: string): Promise<void> {
  const target = new URL(url);
  const name = decodeURIComponent(target.pathname.slice(1));
  target.pathname = '/postgres';

  const client = new Client({ connectionString: target.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (rowCount) return;
    await client.query(`CREATE DATABASE ${escapeIdentifier(name)}`);
    console.log(`✓ база ${name} заведена`);
  } finally {
    await client.end();
  }
}

async function main() {
  const url = databaseUrl();
  try {
    await ensureDatabase(url);
  } catch (error) {
    console.warn('! не удалось проверить или завести базу, пробую как есть:', (error as Error).message);
  }

  const pool = new Pool({ connectionString: url });
  try {
    const folder = join(process.cwd(), 'drizzle');
    await migrate(drizzle(pool), { migrationsFolder: folder });
    console.log('✓ миграции применены');
    await warnIfAppliedChanged(pool, folder);
  } finally {
    await pool.end();
  }
}

/** Правка применённого SQL сама себя в базу не доставит — предупреждаем по сохранённому хешу. */
async function warnIfAppliedChanged(pool: Pool, folder: string): Promise<void> {
  try {
    const journal = JSON.parse(readFileSync(join(folder, 'meta/_journal.json'), 'utf8')) as {
      entries: { tag: string; when: number }[];
    };
    const { rows } = await pool.query<{ hash: string; created_at: string }>(
      'select hash, created_at from drizzle.__drizzle_migrations',
    );
    if (!rows.length) return;

    const applied = new Set(rows.map((row) => row.hash));
    const latest = Math.max(...rows.map((row) => Number(row.created_at)));
    for (const entry of journal.entries) {
      if (entry.when > latest) continue;
      const sql = readFileSync(join(folder, `${entry.tag}.sql`), 'utf8');
      const hash = createHash('sha256').update(sql).digest('hex');
      if (applied.has(hash)) continue;
      logError(
        'migrate',
        new Error(
          `миграция ${entry.tag} изменилась после применения: нужна новая миграция, а базу догнать руками`,
        ),
      );
    }
  } catch (error) {
    console.warn('! не удалось сверить миграции с базой:', (error as Error).message);
  }
}

main().catch((error) => {
  logError('migrate', error);
  process.exit(1);
});
