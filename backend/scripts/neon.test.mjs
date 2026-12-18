import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { neonUrls, pendingMigrations } from './neon.mjs';

const example =
  'postgresql://user:example@ep-demo.region.azure.neon.tech/project?sslmode=require&channel_binding=require';
test('direct and pooled inputs select the same Neon endpoint with certificate verification', () => {
  const config = neonUrls(example);
  assert.equal(
    new URL(config.direct).searchParams.get('sslmode'),
    'verify-full',
  );
  assert.equal(
    new URL(config.pooled).hostname,
    'ep-demo-pooler.region.azure.neon.tech',
  );
  assert.deepEqual(neonUrls(config.pooled), config);
});
test('rejects unexpected hosts and connection overrides without leaking credentials', () => {
  for (const url of [
    example.replace('.tech/', '.tech.invalid/'),
    example + '&host=other',
    'invalid-example',
  ]) {
    assert.throws(
      () => neonUrls(url),
      (e) => !e.message.includes('example'),
    );
  }
});
test('only accepts a completed matching prefix of the repository history', () => {
  const names = pendingMigrations([]);
  const rows = names.map((migration_name) => ({
    migration_name,
    finished_at: new Date(),
    checksum: createHash('sha256')
      .update(
        readFileSync(
          new URL(
            '../prisma/migrations/' + migration_name + '/migration.sql',
            import.meta.url,
          ),
        ),
      )
      .digest('hex'),
  }));
  assert.deepEqual(pendingMigrations(rows.slice(0, 4)), names.slice(4));
  assert.deepEqual(pendingMigrations(rows), []);
  assert.throws(() => pendingMigrations(rows.slice(1)));
  assert.throws(() => pendingMigrations([{ ...rows[0], finished_at: null }]));
  assert.throws(() => pendingMigrations([{ ...rows[0], checksum: 'changed' }]));
});
