import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import type { StackPlan } from 'alchemy/Alchemist';
import { Schema } from 'effect';

import { QuickStagingPlanRejected } from './staging-quick-plan';

// The D1 resource's `migrations` setting, relative to `apps/zloz-team`, as Alchemy stores it.
const directory = '../zloz-server/migrations';
// The same folder found from this file, so tests run from any working directory read it.
const migrationFiles = fileURLToPath(new URL('../../zloz-server/migrations/', import.meta.url));
/**
 * The one migration this release may apply. Staging's history must already hold every earlier
 * file unchanged. Each new migration needs its own review here: name, hash, count and schema.
 */
export const reviewedMigration = '0007_agent_grants.sql';
const reviewedHash = 'f2637c91b6a902a8e5b1bff21a27d7753bbf74521a0851cd0f6b44e1c825bfbc';
const reviewedCount = 7;
const stop = (message: string): never => {
  throw new QuickStagingPlanRejected({ message });
};
export const migrationManifest = async () => {
  const files = (await readdir(migrationFiles, { recursive: true }))
    .filter((name) => name.endsWith('.sql'))
    .sort();
  const manifest = await Promise.all(
    files.map(async (name) => ({
      name,
      hash: createHash('sha256')
        .update(await readFile(migrationFiles + name))
        .digest('hex'),
    })),
  );
  if (
    manifest.length !== reviewedCount ||
    manifest.at(-1)?.name !== reviewedMigration ||
    manifest.at(-1)?.hash !== reviewedHash
  )
    stop('The migration files do not match the reviewed staging release.');
  return manifest;
};
type Migration = { name: string; hash: string };
const HistoryRow = Schema.Struct({
  id: Schema.Int,
  name: Schema.String,
  hash: Schema.String,
  created_at: Schema.NullOr(Schema.Number),
  applied_at: Schema.NullOr(Schema.String),
});
type History = readonly (typeof HistoryRow.Type)[];
const Column = Schema.Struct({
  name: Schema.String,
  type: Schema.String,
  notnull: Schema.Int,
  dflt_value: Schema.NullOr(Schema.String),
});
type Column = typeof Column.Type;
const SchemaObject = Schema.Struct({ type: Schema.String, name: Schema.String });
type SchemaObject = typeof SchemaObject.Type;
export type StagingSnapshot = {
  history: History;
  directory: readonly Column[];
  agentGrant: readonly Column[];
  objects: readonly SchemaObject[];
};
/** Reads what the release verifies. `query` runs one statement on the staging database. */
export const readSnapshot = async (
  query: (sql: string) => Promise<readonly unknown[]>,
): Promise<StagingSnapshot> => ({
  history: Schema.decodeUnknownSync(Schema.Array(HistoryRow))(
    await query('SELECT id,name,hash,created_at,applied_at FROM __alchemy_migrations ORDER BY id'),
  ),
  directory: Schema.decodeUnknownSync(Schema.Array(Column))(
    await query('PRAGMA table_info(diagramDirectory)'),
  ),
  agentGrant: Schema.decodeUnknownSync(Schema.Array(Column))(
    await query('PRAGMA table_info(agentGrant)'),
  ),
  objects: Schema.decodeUnknownSync(Schema.Array(SchemaObject))(
    await query(
      "SELECT type, name FROM sqlite_master WHERE tbl_name = 'agentGrant' AND name NOT LIKE 'sqlite_%' ORDER BY type, name",
    ),
  ),
});
const column = (name: string, type: string, notnull: number) => ({
  name,
  type,
  notnull,
  dflt_value: null,
});
// What SQLite reports for `0007_agent_grants.sql`, in declaration order.
const agentGrantColumns = [
  column('id', 'TEXT', 1),
  column('organizationId', 'TEXT', 1),
  column('createdBy', 'TEXT', 1),
  column('name', 'TEXT', 1),
  column('tokenHash', 'TEXT', 1),
  column('capabilities', 'TEXT', 1),
  column('createdAt', 'INTEGER', 1),
  column('expiresAt', 'INTEGER', 1),
  column('revokedAt', 'INTEGER', 0),
  column('lastUsedAt', 'INTEGER', 0),
];
const agentGrantObjects = [
  { type: 'index', name: 'agentGrant_organization' },
  { type: 'table', name: 'agentGrant' },
  { type: 'trigger', name: 'agent_grant_capacity_on_insert' },
  { type: 'trigger', name: 'agent_grant_immutable_on_update' },
];
const absent = { agentGrant: [], objects: [] };
const applied = { agentGrant: agentGrantColumns, objects: agentGrantObjects };
export function verifyStagingMigration(
  manifest: readonly Migration[],
  snapshot: StagingSnapshot,
  before?: StagingSnapshot,
) {
  const { history } = snapshot;
  const complete = history.length === manifest.length;
  const expected = complete ? manifest : manifest.slice(0, -1);
  if (
    !isDeepStrictEqual(
      history.map(({ name, hash }) => ({ name, hash })),
      expected,
    )
  )
    stop('D1 migration history differs from the release files.');
  // `0006` is in the earlier history either way; `0007`'s table exists exactly when it is applied.
  const revision = snapshot.directory.find((c) => c.name === 'nameRevision');
  const found = {
    agentGrant: snapshot.agentGrant.map(({ name, type, notnull, dflt_value }) => ({
      name,
      type,
      notnull,
      dflt_value,
    })),
    objects: snapshot.objects.map(({ type, name }) => ({ type, name })),
  };
  if (
    !snapshot.directory.some((c) => c.name === 'diagramId') ||
    !(revision?.type === 'INTEGER' && revision.notnull === 1 && revision.dflt_value === '0') ||
    !isDeepStrictEqual(found, complete ? applied : absent)
  )
    stop('Staging schema disagrees with D1 migration history.');
  if (
    before &&
    (!complete || !isDeepStrictEqual(history.slice(0, before.history.length), before.history))
  )
    stop('The migration did not preserve and complete the original D1 history.');
  return complete;
}

export function stagingDatabase(plan: StackPlan, account: string, manifest: readonly Migration[]) {
  const row = Object.values(plan.native.resources).find((r) => r.resource.FQN === 'ZlozTeamAuth');
  if (
    !row ||
    (row.action !== 'noop' && row.action !== 'update') ||
    (row.state.status !== 'created' && row.state.status !== 'updated')
  )
    throw new QuickStagingPlanRejected({ message: 'Expected the existing Teams auth database.' });
  const { databaseId, accountId } = row.state.attr;
  if (
    row.resource.Type !== 'Cloudflare.D1Database' ||
    row.renamedFrom?.length ||
    !account ||
    accountId !== account ||
    !Schema.is(Schema.String.check(Schema.isUUID()))(databaseId) ||
    !isDeepStrictEqual(row.state.props, { migrations: directory }) ||
    (row.action === 'update' && !isDeepStrictEqual(row.props, row.state.props))
  )
    stop('Unexpected staging database identity or settings.');
  if (row.action === 'update') {
    const prior = Object.fromEntries(manifest.slice(0, -1).map((m) => [m.name, m.hash]));
    if (
      !isDeepStrictEqual(row.state.attr.migrationsHashes, prior) ||
      (row.state.attr.readReplication?.mode ?? 'disabled') !== 'disabled'
    )
      stop(
        'The D1 update must advance exactly the reviewed migration from the recorded predecessor.',
      );
  }
  return { databaseId: String(databaseId), pending: row.action === 'update' };
}

export async function inspectStagingDatabase(account: string, databaseId: string) {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!token) stop('Missing staging Cloudflare credentials.');
  const query = async (sql: string) => {
    const response = await fetch(
      'https://api.cloudflare.com/client/v4/accounts/' +
        encodeURIComponent(account) +
        '/d1/database/' +
        encodeURIComponent(databaseId) +
        '/query',
      {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
        headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
        body: JSON.stringify({ sql }),
      },
    );
    if (!response.ok) stop('Could not read staging D1 metadata (HTTP ' + response.status + ').');
    const envelope = Schema.decodeUnknownSync(
      Schema.Struct({
        success: Schema.Literal(true),
        result: Schema.Tuple([
          Schema.Struct({ success: Schema.Literal(true), results: Schema.Array(Schema.Unknown) }),
        ]),
      }),
    )(await response.json());
    return envelope.result[0].results;
  };
  return readSnapshot(query);
}
