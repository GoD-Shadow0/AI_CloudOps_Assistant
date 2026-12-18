import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { parseEnv } from 'node:util';
import pg from 'pg';

export function neonConfig() {
  const path = new URL('../.env', import.meta.url);
  const file = existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {};
  return neonUrls(process.env.NEON_DATABASE_URL || file.DATABASE_URL);
}

export function neonUrls(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw Error('Set NEON_DATABASE_URL or DATABASE_URL in backend/.env.');
  }
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !/^ep-[a-z0-9-]+(?:\.[a-z0-9-]+)+\.neon\.tech$/i.test(url.hostname) ||
    !url.username ||
    !url.password ||
    url.pathname.length < 2 ||
    (url.port && url.port !== '5432') ||
    [...url.searchParams.keys()].some(
      (k) => !['sslmode', 'channel_binding'].includes(k),
    )
  ) {
    throw Error(
      'Use a Neon PostgreSQL connection string with the default public schema.',
    );
  }
  url.searchParams.set('sslmode', 'verify-full');
  const [endpoint, ...region] = url.hostname.split('.');
  const name = endpoint.replace(/-pooler$/, '');
  url.hostname = [name, ...region].join('.');
  const direct = url.href;
  const id = createHash('sha256')
    .update(url.hostname + url.pathname)
    .digest('hex')
    .slice(0, 24);
  url.hostname = [name + '-pooler', ...region].join('.');
  return { direct, pooled: url.href, id };
}

const migrations = new URL('../prisma/migrations/', import.meta.url);
const files = readdirSync(migrations, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();
export function pendingMigrations(rows) {
  const applied = new Map(rows.map((r) => [r.migration_name, r]));
  if (applied.size !== rows.length || rows.length > files.length)
    throw Error('Unexpected Prisma migration history.');
  for (const name of files.slice(0, rows.length)) {
    const row = applied.get(name);
    if (!row?.finished_at)
      throw Error('Incomplete or unexpected Prisma migration history.');
    const sql = readFileSync(
      new URL(name + '/migration.sql', migrations),
      'utf8',
    ).replaceAll('\r\n', '\n');
    if (
      ![sql, sql.replaceAll('\n', '\r\n')].some(
        (text) =>
          createHash('sha256').update(text).digest('hex') === row.checksum,
      )
    )
      throw Error('Migration checksum mismatch for ' + name);
  }
  return files.slice(rows.length);
}

async function inspect(connectionString) {
  const client = new pg.Client({
    connectionString,
    enableChannelBinding: true,
    connectionTimeoutMillis: 15000,
    query_timeout: 15000,
  });
  try {
    await client.connect();
    await client.query('BEGIN READ ONLY');
    const {
      rows: [info],
    } =
      await client.query(`SELECT current_setting('server_version_num')::int/10000 AS major,
      to_regclass('public._prisma_migrations') IS NOT NULL AS history,
      (SELECT count(*)::int FROM information_schema.tables WHERE table_schema='public') AS tables`);
    if (!info.history && info.tables)
      throw Error('Existing tables have no Prisma migration history.');
    const rows = info.history
      ? (
          await client.query(
            'SELECT migration_name, checksum, finished_at FROM public._prisma_migrations WHERE rolled_back_at IS NULL',
          )
        ).rows
      : [];
    await client.query('ROLLBACK');
    return {
      major: info.major,
      applied: rows.length,
      pending: pendingMigrations(rows),
    };
  } finally {
    await client.end();
  }
}

export async function checkNeon(config) {
  for (const route of ['direct', 'pooled']) {
    let state;
    try {
      state = await inspect(config[route]);
    } catch (error) {
      const message =
        /^(Unexpected Prisma|Incomplete or unexpected Prisma|Migration checksum|Existing tables)/.test(
          error.message,
        )
          ? error.message
          : 'Check network, TLS and credentials.';
      throw Error('Neon ' + route + ' check failed. ' + message);
    }
    console.log(
      'Neon ' +
        route +
        ' TLS verified. PostgreSQL ' +
        state.major +
        ', ' +
        state.applied +
        ' matching migrations.',
    );
    if (route === 'pooled') return state.pending;
  }
}
