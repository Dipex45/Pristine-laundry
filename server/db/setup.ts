/**
 * Database start-up for `npm run dev` and `npm start`:
 *  1. In development (USE_EMBEDDED_POSTGRES=true) start a real PostgreSQL inside data/pg.
 *  2. Apply any pending Prisma migrations.
 * In production USE_EMBEDDED_POSTGRES is false and DATABASE_URL points at hosted PostgreSQL.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();

async function startEmbedded() {
  const url = new URL(process.env.DATABASE_URL!);
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const dataDir = path.join(ROOT, 'data', 'pg');
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    port: Number(url.port || 5432),
    persistent: true,
    // UTF-8 so names like "Ọlá" and the ₦ sign are stored correctly (Windows would
    // otherwise pick its old WIN1252 character set).
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => undefined,
  });
  if (!fs.existsSync(path.join(dataDir, 'PG_VERSION'))) {
    console.log('[db] Creating the development database (first run only)...');
    await pg.initialise();
  }
  await pg.start();
  try {
    await pg.createDatabase(url.pathname.replace(/^\//, ''));
  } catch {
    // Already exists.
  }
  console.log(`[db] Development PostgreSQL running on port ${url.port}`);
  return pg;
}

async function assertUtf8() {
  const { prisma } = await import('./client');
  const [row] = await prisma.$queryRaw<{ server_encoding: string }[]>`SHOW server_encoding`;
  if (row.server_encoding !== 'UTF8') {
    throw new Error(`The database uses ${row.server_encoding}, but Pristine needs UTF8. Create the database with UTF-8 encoding.`);
  }
}

function migrate() {
  const cli = path.join(ROOT, 'node_modules', 'prisma', 'build', 'index.js');
  const r = spawnSync(process.execPath, [cli, 'migrate', 'deploy'], { stdio: 'pipe', env: process.env, encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(r.stdout, r.stderr);
    throw new Error('Database migration failed');
  }
  const applied = (r.stdout.match(/Applying migration/g) ?? []).length;
  console.log(applied ? `[db] Applied ${applied} migration(s)` : '[db] Database is up to date');
}

export async function setupDatabase() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.');
  const embedded = process.env.USE_EMBEDDED_POSTGRES === 'true' ? await startEmbedded() : null;
  await assertUtf8();
  migrate();
  return embedded;
}
