import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

// Each invocation owns a fresh PostgreSQL engine and a fresh upload directory.
const database = await PGlite.create();
const socket = new PGLiteSocketServer({
  db: database,
  host: '127.0.0.1',
  port: 0,
});
let testExit = 1;
const uploads = await mkdtemp(join(tmpdir(), 'cloudops-test-'));
try {
  for (const migration of (
    await readdir('prisma/migrations', { withFileTypes: true })
  )
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))) {
    await database.exec(
      await readFile(
        join('prisma/migrations', migration.name, 'migration.sql'),
        'utf8',
      ),
    );
    if (migration.name === '20260918082432_phase7_log_management') {
      await database.exec(`
        INSERT INTO "User" ("id","name","email","password","updatedAt") VALUES ('upgrade-user','Migration fixture','upgrade@example.test','unused',now());
        INSERT INTO "Project" ("id","name","userId","updatedAt") VALUES ('upgrade-project','Existing project','upgrade-user',now());
        INSERT INTO "Deployment" ("id","projectId","environment","updatedAt") VALUES ('upgrade-deployment','upgrade-project','staging',now());
        INSERT INTO "LogFile" ("id","deploymentId","originalName","storageKey","fileSize","mimeType","updatedAt") VALUES ('upgrade-log','upgrade-deployment','legacy.log','legacy/fixture.log',12,'text/plain',now());
      `);
    }
  }
  const { rows } = await database.query(
    'SELECT "originalName","fileSize" FROM "LogFile" WHERE "id"=$1',
    ['upgrade-log'],
  );
  if (
    rows.length !== 1 ||
    rows[0].originalName !== 'legacy.log' ||
    rows[0].fileSize !== 12
  )
    throw new Error('Legacy metadata did not survive upgrade');
  await socket.start();
  const child = spawn(
    process.execPath,
    [
      'node_modules/jest/bin/jest.js',
      '--config',
      'test/jest-e2e.json',
      '--runInBand',
      ...process.argv.slice(2),
    ],
    {
      stdio: 'inherit',
      env: {
        ...process.env,
        DATABASE_URL:
          'postgresql://postgres:postgres@' +
          socket.getServerConn() +
          '/postgres',
        JWT_SECRET: randomBytes(32).toString('hex'),
        DATABASE_POOL_MAX: '1',
        LOG_STORAGE_DIR: uploads,
        STORAGE_PROVIDER: 'local',
        CLOUDOPS_FULL_TEST: '0',
        AI_SERVICE_URL: 'http://127.0.0.1:1',
        AI_INTERNAL_TOKEN: randomBytes(32).toString('hex'),
      },
    },
  );
  testExit = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code) => resolve(code ?? 1));
  });
} finally {
  await socket.stop();
  await database.close();
  await rm(uploads, { recursive: true, force: true });
}
process.exitCode = testExit;
