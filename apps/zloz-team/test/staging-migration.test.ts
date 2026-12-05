import { Database } from 'bun:sqlite';
import { expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';

import {
  migrationManifest,
  readSnapshot,
  reviewedMigration,
  verifyStagingMigration,
  type StagingSnapshot,
} from '../tools/staging-migration';

// Staging's database before and after the release, built from the real migration files and
// recorded the way Alchemy records them on D1.
const manifest = await migrationManifest();
const database = new Database(':memory:');
database.run(
  'CREATE TABLE __alchemy_migrations (id INTEGER PRIMARY KEY, name TEXT NOT NULL, hash TEXT NOT NULL, created_at INTEGER, applied_at TEXT)',
);
const query = async (sql: string) => database.query(sql).all();
const applyThrough = async (count: number) => {
  const applied = database
    .query<{ n: number }, []>('SELECT COUNT(*) AS n FROM __alchemy_migrations')
    .get();
  for (const { name, hash } of manifest.slice(applied?.n ?? 0, count)) {
    database.run(
      await readFile(new URL(`../../zloz-server/migrations/${name}`, import.meta.url), 'utf8'),
    );
    database
      .query(
        'INSERT INTO __alchemy_migrations (name, hash, created_at, applied_at) VALUES (?, ?, NULL, ?)',
      )
      .run(name, hash, '2026-12-05 10:00:00');
  }
};
await applyThrough(manifest.length - 1);
const pending = await readSnapshot(query);
await applyThrough(manifest.length);
const complete = await readSnapshot(query);

test('the reviewed release is the repository migrations, ending with the agent grants', () => {
  expect(manifest).toHaveLength(7);
  expect(manifest.at(-1)?.name).toBe(reviewedMigration);
  expect(pending.history).toHaveLength(6);
  expect(complete.history).toHaveLength(7);
});

test('staging release verifies the pending migration, a successful apply and an already-applied retry', () => {
  expect(verifyStagingMigration(manifest, pending)).toBe(false);
  expect(verifyStagingMigration(manifest, complete, pending)).toBe(true);
  expect(verifyStagingMigration(manifest, complete, complete)).toBe(true);
});

test('staging release refuses divergent history, schema that disagrees with it and rewritten rows', () => {
  const changeFirst = (change: Partial<StagingSnapshot['history'][number]>) =>
    complete.history.map((row, index) => (index === 0 ? { ...row, ...change } : row));
  const withoutRevision = complete.directory.filter(({ name }) => name !== 'nameRevision');
  const altered: StagingSnapshot[] = [
    { ...complete, history: complete.history.toReversed() },
    { ...complete, history: [...complete.history, ...complete.history.slice(-1)] },
    { ...complete, history: changeFirst({ hash: 'drift' }) },
    { ...complete, history: changeFirst({ applied_at: 'changed' }) },
    { ...complete, agentGrant: [], objects: [] },
    { ...complete, objects: complete.objects.filter(({ type }) => type !== 'trigger') },
    {
      ...complete,
      agentGrant: complete.agentGrant.map((column) =>
        column.name === 'revokedAt' ? { ...column, notnull: 1 } : column,
      ),
    },
    { ...complete, directory: withoutRevision },
    { ...pending, agentGrant: complete.agentGrant, objects: complete.objects },
    pending,
  ];
  for (const snapshot of altered)
    expect(() => verifyStagingMigration(manifest, snapshot, pending)).toThrow();
  expect(() =>
    verifyStagingMigration(manifest, { ...pending, directory: withoutRevision }),
  ).toThrow();
});
