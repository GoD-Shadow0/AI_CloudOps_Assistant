// Offline only. No credentials, cloud endpoints or application workers.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const migrations = new URL('../prisma/migrations/', import.meta.url);
const names = (await readdir(migrations, { withFileTypes: true }))
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();
async function snapshot(db) {
  const result = {};
  const { rows } = await db.query(
    "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
  );
  for (const { tablename } of rows) {
    assert.match(tablename, /^[a-zA-Z_]+$/);
    result[tablename] = (
      await db.query(
        `SELECT to_jsonb(t)::text AS row FROM "${tablename}" t ORDER BY 1`,
      )
    ).rows;
  }
  return result;
}

const source = await PGlite.create();
let archive, expected;
try {
  for (const name of names)
    await source.exec(
      await readFile(new URL(name + '/migration.sql', migrations), 'utf8'),
    );
  await source.exec(`
 INSERT INTO "User"(id,name,email,password,"updatedAt") VALUES ('fixture','Offline','restore@example.test','fixture',now());
 INSERT INTO "Project"(id,name,"userId","updatedAt") VALUES ('project','Recovery','fixture',now());
 INSERT INTO "Deployment"(id,"projectId",environment,status,"updatedAt") VALUES ('release','project','staging','FAILED',now());
 INSERT INTO "LogFile"(id,"deploymentId","originalName","storageKey","fileSize","mimeType","updatedAt") VALUES ('log','release','test.log','fixture.log',5,'text/plain',now());
 INSERT INTO "AIAnalysis"(id,"logFileId",status,result,"updatedAt") VALUES ('analysis','log','COMPLETED','{"errors":1}',now());
 INSERT INTO "Prediction"(id,"analysisId","riskScore","successProbability",category,"modelVersion","trainingData",features) VALUES ('prediction','analysis',0.7,0.3,'HIGH','fixture','synthetic','{"errors":1}');
 INSERT INTO "Report"(id,"userId","deploymentId",title,snapshot) VALUES ('report','fixture','release','Recovery','{"summary":"test"}');
 INSERT INTO "PendingDeletion"(kind,key) VALUES ('log','stale.log');
 INSERT INTO "RateLimit"(key,hits,"expiresAt") VALUES ('fixture-bucket',3,now()+interval '1 minute');
 `);
  expected = await snapshot(source);
  archive = await source.dumpDataDir('gzip');
} finally {
  await source.close();
}
const restored = await PGlite.create({ loadDataDir: archive });
try {
  assert.deepEqual(await snapshot(restored), expected);
  await restored.exec(`DELETE FROM "User" WHERE id='fixture'`);
  const after = await snapshot(restored);
  for (const key of Object.keys(after)) {
    if (key !== 'PendingDeletion' && key !== 'RateLimit')
      assert.equal(after[key].length, 0);
  }
  assert.deepEqual(
    (
      await restored.query(
        'SELECT kind,key FROM "PendingDeletion" ORDER BY kind,key',
      )
    ).rows,
    [
      { kind: 'documents', key: 'fixture' },
      { kind: 'log', key: 'fixture.log' },
      { kind: 'log', key: 'stale.log' },
    ],
  );
  console.log(
    'Recovery passed:',
    names.length,
    'migrations,',
    Object.keys(expected).length,
    'tables, all rows identical, cascades and both cleanup triggers verified',
  );
} finally {
  await restored.close();
}
