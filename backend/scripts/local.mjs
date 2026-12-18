// Use loopback PostgreSQL unless the separate Neon launcher is selected.
import EmbeddedPostgres from 'embedded-postgres';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseEnv } from 'node:util';
import { r2Config } from './r2-config.mjs';
import { checkNeon, neonConfig } from './neon.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const backend = join(root, 'backend'),
  frontend = join(root, 'frontend'),
  ai = join(root, 'ai-service');
const test = process.argv.includes('--test');
const neon = !test && process.argv.includes('--neon') ? neonConfig() : null;
delete process.env.NEON_DATABASE_URL;
delete process.env.DATABASE_URL;
delete process.env.DIRECT_URL;
const storage = r2Config(!test && process.argv.includes('--r2'));
const check = process.argv.includes('--check-openrouter');
const live = !test && (check || process.argv.includes('--openrouter'));
const provider = {};
const checkVectors = !test && process.argv.includes('--check-qdrant');
const vectors = !test && (checkVectors || process.argv.includes('--qdrant'));
const runtime = join(root, '.runtime');
let workspace = 'local';
if (vectors) {
  const path = join(ai, '.env.qdrant');
  const config = existsSync(path) ? parseEnv(await readFile(path, 'utf8')) : {};
  const endpoint = process.env.QDRANT_URL?.trim() || config.QDRANT_URL?.trim();
  const key =
    process.env.QDRANT_API_KEY?.trim() || config.QDRANT_API_KEY?.trim();
  if (
    !endpoint ||
    !/^https:\/\/(?:[a-z0-9-]+\.)+cloud\.qdrant\.io(?::(?:6333|443))?\/?$/i.test(
      endpoint,
    )
  ) {
    console.error(
      'Set QDRANT_URL to your HTTPS Qdrant Cloud cluster endpoint in ai-service/.env.qdrant.',
    );
    process.exit(1);
  }
  if (!key || /\s/.test(key)) {
    console.error(
      'Set QDRANT_API_KEY to a Database API key in ai-service/.env.qdrant.',
    );
    process.exit(1);
  }
  const url = new URL(endpoint);
  provider.QDRANT_URL = url.origin;
  provider.QDRANT_API_KEY = key;
  provider.EMBEDDING_MODE = 'semantic';
  provider.FASTEMBED_CACHE_PATH = join(runtime, 'embedding-models');
  // Keep account deletion jobs bound to the document store that owns them.
  workspace =
    'qdrant-' +
    createHash('sha256').update(url.hostname).digest('hex').slice(0, 24);
}
delete process.env.QDRANT_URL;
delete process.env.QDRANT_API_KEY;
if (live) {
  const path = join(ai, '.env.openrouter');
  const config = existsSync(path) ? parseEnv(await readFile(path, 'utf8')) : {};
  for (const name of ['OPENROUTER_API_KEY', 'OPENROUTER_MODEL']) {
    const value = process.env[name]?.trim() || config[name]?.trim();
    if (!value || /\s/.test(value)) {
      console.error(
        'Set ' + name + ' in ai-service/.env.openrouter or the shell.',
      );
      process.exit(1);
    }
    provider[name] = value;
  }
  if (!provider.OPENROUTER_MODEL.endsWith(':free')) {
    console.error('The local OpenRouter launcher only accepts :free models.');
    process.exit(1);
  }
  provider.AI_MODE = 'openrouter';
}
// Keep provider credentials out of PostgreSQL, Prisma, NestJS and Next.js.
delete process.env.OPENROUTER_API_KEY;
delete process.env.OPENROUTER_MODEL;
const python =
  process.env.CLOUDOPS_PYTHON ||
  join(
    ai,
    '.venv',
    process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
  );
if ((live && check) || checkVectors) {
  await finished(
    spawn(
      python,
      ['-m', checkVectors ? 'app.check_qdrant' : 'app.check_openrouter'],
      {
        cwd: ai,
        env: { ...process.env, ...provider },
        stdio: 'inherit',
        windowsHide: true,
      },
    ),
  ).catch(() => process.exit(1));
  process.exit(0);
}
if (neon) {
  const pending = await checkNeon(neon);
  if (pending.length) {
    console.error(
      'Neon needs ' +
        pending.length +
        ' migrations. No changes made. See docs/NEON.md.',
    );
    process.exit(2);
  }
  workspace = 'neon-' + neon.id;
}
await mkdir(runtime, { recursive: true });
const dir = test
  ? await mkdtemp(join(runtime, 'qa-'))
  : join(runtime, workspace);
await mkdir(dir, { recursive: true });
const secretsFile = join(dir, 'secrets.json');
if (!existsSync(secretsFile)) {
  const secret = () => randomBytes(32).toString('hex');
  await writeFile(
    secretsFile,
    JSON.stringify({ db: secret(), jwt: secret(), ai: secret() }),
    { flag: 'wx', mode: 0o600 },
  );
}
const secrets = JSON.parse(await readFile(secretsFile, 'utf8'));
const ports = [];
async function available(preferred) {
  const server = net.createServer();
  await new Promise((ok, fail) =>
    server.once('error', fail).listen(preferred, '127.0.0.1', ok),
  );
  const port = server.address().port;
  await new Promise((ok) => server.close(ok));
  if (ports.includes(port)) return available(0);
  ports.push(port);
  return port;
}
const webPort = await available(
    test ? 0 : Number(process.env.WEB_PORT || 3000),
  ),
  apiPort = await available(test ? 0 : Number(process.env.API_PORT || 3001));
const aiPort = await available(
    test ? 0 : Number(process.env.INTELLIGENCE_PORT || 8000),
  ),
  pgPort = neon
    ? 0
    : await available(test ? 0 : Number(process.env.LOCAL_PG_PORT || 55432));
const dbDir = join(dir, 'postgres');
const pg = neon
  ? null
  : new EmbeddedPostgres({
      databaseDir: dbDir,
      user: 'cloudops',
      password: secrets.db,
      port: pgPort,
      persistent: true,
      authMethod: 'scram-sha-256',
      initdbFlags: ['--encoding=UTF8'],
      postgresFlags: ['-c', 'listen_addresses=127.0.0.1'],
      onLog: () => {},
      onError: (msg) => {
        if (/FATAL|PANIC|error:/i.test(String(msg)))
          console.error(String(msg).replaceAll(secrets.db, '[redacted]'));
      },
    });
const origin = 'http://127.0.0.1:' + webPort;
const env = {
  ...process.env,
  DATABASE_URL:
    'postgresql://cloudops:' +
    secrets.db +
    '@127.0.0.1:' +
    pgPort +
    '/postgres',
  JWT_SECRET: secrets.jwt,
  AI_INTERNAL_TOKEN: secrets.ai,
  STORAGE_PROVIDER: 'local',
  LEGACY_LOG_STORAGE: 'local',
  LOG_STORAGE_DIR: join(dir, 'uploads'),
  QDRANT_URL: '',
  QDRANT_API_KEY: '',
  QDRANT_PATH: join(dir, 'qdrant'),
  AI_MODE: 'demo',
  EMBEDDING_MODE: test ? 'lexical' : process.env.EMBEDDING_MODE || 'lexical',
  AI_SERVICE_URL: 'http://127.0.0.1:' + aiPort,
  BACKEND_URL: 'http://127.0.0.1:' + apiPort,
  FRONTEND_ORIGIN: origin,
  PUBLIC_ORIGIN: origin,
  HOST: '127.0.0.1',
  NEXT_TELEMETRY_DISABLED: '1',
  FASTEMBED_CACHE_PATH: join(runtime, 'embedding-models'),
};
const children = new Set();
function launch(command, args, cwd, extra = {}) {
  const child = spawn(command, args, {
    cwd,
    env: { ...env, ...extra },
    stdio: 'inherit',
    windowsHide: true,
  });
  children.add(child);
  child.once('exit', () => children.delete(child));
  return child;
}
function finished(child) {
  return new Promise((ok, fail) => {
    child.once('error', fail);
    child.once('exit', (code, signal) =>
      code === 0
        ? ok()
        : fail(Error('Process exited with ' + (code ?? signal))),
    );
  });
}
async function ready(url, child) {
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) throw Error('Service failed to start');
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(1000) })).ok) return;
    } catch {}
    await sleep(400);
  }
  throw Error('Service readiness timeout at ' + new URL(url).pathname);
}
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await Promise.all(
    [...children].map(
      (child) =>
        new Promise((ok) => {
          child.once('exit', ok);
          child.kill();
        }),
    ),
  );
  await pg?.stop();
}
try {
  if (pg) {
    if (!existsSync(join(dbDir, 'PG_VERSION'))) await pg.initialise();
    await pg.start();
    await finished(
      launch(
        process.execPath,
        ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
        backend,
      ),
    );
  }
  const fastapi = launch(
    python,
    [
      '-m',
      'uvicorn',
      'app.main:app',
      '--host',
      '127.0.0.1',
      '--port',
      String(aiPort),
      '--no-access-log',
    ],
    ai,
    provider,
  );
  await ready(env.AI_SERVICE_URL + '/health', fastapi);
  const api = launch(process.execPath, ['dist/src/main.js'], backend, {
    ...storage,
    ...(neon
      ? {
          DATABASE_URL: neon.pooled,
          DATABASE_POOL_MAX: '4',
          LOG_STORAGE_DIR: join(backend, 'uploads', 'logs'),
        }
      : {}),
    PORT: String(apiPort),
  });
  await ready(env.BACKEND_URL + '/health', api);
  if (test) {
    await finished(
      launch(
        process.execPath,
        [
          'node_modules/jest/bin/jest.js',
          '--config',
          'test/jest-e2e.json',
          '--runInBand',
        ],
        backend,
        { CLOUDOPS_FULL_TEST: '1' },
      ),
    );
  }
  const web = launch(
    process.execPath,
    [
      'node_modules/next/dist/bin/next',
      'start',
      '--hostname',
      '127.0.0.1',
      '--port',
      String(webPort),
    ],
    frontend,
  );
  await ready(origin + '/login', web);
  console.log('AI mode: ' + (live ? 'OpenRouter' : 'demo'));
  if (neon) console.log('Database: Neon PostgreSQL');
  if (vectors) console.log('Qdrant Cloud semantic search enabled.');
  console.log('New log storage: ' + (storage.STORAGE_PROVIDER || 'local'));
  console.log('CloudOps workspace available at ' + origin);
  if (test) {
    await finished(
      launch(
        process.execPath,
        ['node_modules/@playwright/test/cli.js', 'test'],
        frontend,
        { PLAYWRIGHT_BASE_URL: origin },
      ),
    );
  } else {
    await new Promise((ok, fail) => {
      process.once('SIGINT', ok);
      process.once('SIGTERM', ok);
      for (const child of [api, web, fastapi])
        child.once('exit', () => fail(Error('A service stopped')));
    });
  }
} finally {
  await stop();
  if (test)
    await rm(dir, {
      recursive: true,
      force: true,
      maxRetries: 4,
      retryDelay: 300,
    });
}
