import type { D1Database } from '@cloudflare/workers-types';
import type { Auth as BetterAuth } from 'better-auth';
import { Boolean as Bool, Config, Option, Schema } from 'effect';

import {
  AgentCapability,
  agentCapabilities,
  type AgentGrantView,
  CreateAgentGrant,
  RevokeAgentGrant,
} from './agent-contract';
import type { authOptions } from './auth-options';
import { problem } from './bootstrap';
import { epochSql } from './date-sql';
import { BodyRejected, bodyText } from './http-body';

type NativeAuth = Readonly<{
  api: Pick<BetterAuth<ReturnType<typeof authOptions>>['api'], 'getSession'>;
}>;

/** ADR 0137. Grant issue, MCP discovery and the Domain must agree on the same switches. */
export const agentAccessConfig = Config.all({
  agentAccess: Config.Boolean('ZLOZ_AGENT_ACCESS').pipe(Config.withDefault(false)),
  decisionAuthoring: Config.Boolean('ZLOZ_DECISION_AUTHORING').pipe(Config.withDefault(false)),
  proposals: Config.Boolean('ZLOZ_AGENT_PROPOSALS').pipe(Config.withDefault(false)),
}).pipe(
  Config.map(({ agentAccess, decisionAuthoring, proposals }) => ({
    agentAccess,
    decisionAuthoring,
    proposalsEnabled: agentAccess && decisionAuthoring && proposals,
  })),
);

/** A Domain actor: agents never share an identity with a person (ADR 0136). */
export type AgentActor = Readonly<{ userId: string; sessionId: string }>;
export type AgentPrincipal = Readonly<{
  grantId: string;
  teamId: string;
  name: string;
  capabilities: ReadonlyArray<AgentCapability>;
  actor: AgentActor;
}>;

const tokenPrefix = 'zloz_agent_';
const tokenPattern = /^zloz_agent_[A-Za-z0-9_-]{43}$/;
const grantIdPattern = /^[0-9a-f]{32}$/;
const dayMs = 86_400_000;
const touchIntervalMs = 60_000;

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

export const hashAgentToken = async (token: string) =>
  hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));

export const agentActorFor = (grantId: string): AgentActor => ({
  userId: `agent_${grantId}`,
  sessionId: `grant_${grantId}`,
});

/** The grant behind an agent actor; none for every other actor. */
export const agentGrantIdOf = (actor: AgentActor): Option.Option<string> =>
  Option.some(actor.sessionId.slice('grant_'.length)).pipe(
    Option.filter(
      (grantId) =>
        actor.sessionId.startsWith('grant_') &&
        grantIdPattern.test(grantId) &&
        actor.userId === `agent_${grantId}`,
    ),
  );
export const isAgentActor = (actor: AgentActor) => actor.sessionId.startsWith('grant_');

type GrantRow = {
  id: string;
  organizationId: string;
  name: string;
  capabilities: string;
};
const GrantCapabilities = Schema.fromJsonString(Schema.Array(AgentCapability));
const capabilitiesOf = Schema.decodeUnknownSync(GrantCapabilities);

// A grant is live while it is unrevoked, unexpired and its creator is still an owner or editor
// of the same team. Every check reads the current rows; nothing is cached.
const liveGrantSql = `SELECT agentGrant.id, agentGrant.organizationId, agentGrant.name, agentGrant.capabilities
  FROM agentGrant JOIN member ON member.organizationId = agentGrant.organizationId AND member.userId = agentGrant.createdBy
  WHERE agentGrant.revokedAt IS NULL AND agentGrant.expiresAt > ? AND member.role IN ('owner', 'editor')`;

export async function resolveAgentToken(
  db: D1Database,
  token: string,
  now: number,
): Promise<Option.Option<AgentPrincipal>> {
  if (!tokenPattern.test(token)) return Option.none();
  const row = await db
    .prepare(`${liveGrantSql} AND agentGrant.tokenHash = ?`)
    .bind(now, await hashAgentToken(token))
    .first<GrantRow>();
  return Option.fromNullishOr(row).pipe(
    Option.map((grant) => ({
      grantId: grant.id,
      teamId: grant.organizationId,
      name: grant.name,
      capabilities: capabilitiesOf(grant.capabilities),
      actor: agentActorFor(grant.id),
    })),
  );
}

async function liveActorGrant(
  db: D1Database,
  grantId: Option.Option<string>,
  teamId: string,
  now: number,
) {
  if (Option.isNone(grantId)) return Option.none();
  const row = await db
    .prepare(`${liveGrantSql} AND agentGrant.id = ? AND agentGrant.organizationId = ?`)
    .bind(now, grantId.value, teamId)
    .first<GrantRow>();
  return Option.fromNullishOr(row).pipe(
    Option.map(({ id, name, capabilities }) => ({
      id,
      name,
      capabilities: capabilitiesOf(capabilities),
    })),
    Option.filter((grant) => grant.capabilities.includes('read')),
  );
}

/** A proposal capability never grants edit access, even through another route. */
export async function agentMayAccess(
  db: D1Database,
  actor: AgentActor,
  teamId: string,
  edit: boolean,
  now: number,
): Promise<boolean> {
  return !edit && Option.isSome(await liveActorGrant(db, agentGrantIdOf(actor), teamId, now));
}

/** Re-read D1 at the command boundary. Only the grant supplies the recorded name and id. */
export async function resolveAgentProposer(
  db: D1Database,
  actor: AgentActor,
  teamId: string,
  now: number,
  proposalsEnabled: boolean,
) {
  const grantId = agentGrantIdOf(actor).pipe(Option.filter(() => proposalsEnabled));
  return (await liveActorGrant(db, grantId, teamId, now)).pipe(
    Option.filter((grant) => grant.capabilities.includes('propose')),
    Option.map(({ id, name }) => ({ kind: 'agent' as const, grantId: id, name })),
  );
}

/** Best effort and coarse: at most one write a minute per grant. */
export const touchAgentGrant = (db: D1Database, grantId: string, now: number) =>
  db
    .prepare(
      'UPDATE agentGrant SET lastUsedAt = ?1 WHERE id = ?2 AND (lastUsedAt IS NULL OR lastUsedAt <= ?1 - ?3)',
    )
    .bind(now, grantId, touchIntervalMs)
    .run()
    .then(
      () => undefined,
      () => undefined,
    );

type ViewRow = {
  id: string;
  name: string;
  capabilities: string;
  createdBy: string;
  createdAt: number;
  expiresAt: number;
  revokedAt: number | null;
  lastUsedAt: number | null;
};
const viewOf = (row: ViewRow): AgentGrantView => ({
  ...row,
  capabilities: capabilitiesOf(row.capabilities),
});
const strict = { onExcessProperty: 'error' } as const;
const json = <A>(value: A, status = 200) =>
  Response.json(value, { status, headers: { 'cache-control': 'private, no-store' } });

/**
 * Owner routes, cookie sessions only: `GET /api/zloz/teams/{team}/agents`,
 * `POST …/agents/create` and `POST …/agents/revoke`. The Worker applies the Origin check.
 */
export async function handleAgentGrantRequest(
  request: Request,
  db: D1Database,
  auth: NativeAuth,
  endpoint: string,
  now: number,
  proposalsEnabled = false,
): Promise<Response> {
  const match = new URL(request.url).pathname.match(
    /^\/api\/zloz\/teams\/([A-Za-z0-9_-]{1,128})\/agents(?:\/(create|revoke))?$/,
  );
  if (!match) return problem(404, 'Missing', 'This page is unavailable.');
  const teamId = match[1]!;
  const action = match[2];
  if ((action ? 'POST' : 'GET') !== request.method)
    return problem(405, 'MethodNotAllowed', 'Use an agent action.');
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return problem(401, 'SignInRequired', 'Sign in to continue.');
  const owner = await db
    .prepare(
      `SELECT member.role FROM member JOIN session ON session.userId = member.userId WHERE member.organizationId = ? AND member.userId = ? AND session.id = ? AND ${epochSql('session.expiresAt')} > ?`,
    )
    .bind(teamId, session.user.id, session.session.id, now)
    .first<{ role: string }>();
  if (owner?.role !== 'owner')
    return problem(403, 'OwnerRequired', 'Only a team owner can manage agent access.');

  if (!action) {
    // Keep every live grant reachable for revocation, even after heavy grant turnover.
    const rows = await db
      .prepare(
        `SELECT id, name, capabilities, createdBy, createdAt, expiresAt, revokedAt, lastUsedAt
          FROM agentGrant WHERE organizationId = ?
          ORDER BY (revokedAt IS NULL AND expiresAt > ?) DESC, createdAt DESC, id DESC LIMIT 50`,
      )
      .bind(teamId, now)
      .all<ViewRow>();
    return json({ grants: rows.results.map(viewOf), endpoint, proposalsEnabled });
  }
  if (!request.headers.get('content-type')?.startsWith('application/json'))
    return problem(415, 'JsonRequired', 'Submit a JSON agent action.');
  let text: string;
  try {
    text = await bodyText(request, 1024);
  } catch (error) {
    if (error instanceof BodyRejected)
      return problem(413, 'BodyTooLarge', 'This form is too large.');
    throw error;
  }

  if (action === 'revoke') {
    const input = Schema.decodeUnknownOption(Schema.fromJsonString(RevokeAgentGrant), strict)(text);
    if (Option.isNone(input)) return problem(400, 'InvalidGrant', 'Choose an agent grant.');
    const result = await db
      .prepare(
        'UPDATE agentGrant SET revokedAt = ? WHERE id = ? AND organizationId = ? AND revokedAt IS NULL',
      )
      .bind(now, input.value.grantId, teamId)
      .run();
    return Bool.match(result.meta.changes > 0, {
      onFalse: () =>
        problem(409, 'Changed', 'This grant is already revoked or not part of this team.'),
      onTrue: () => json({ revoked: input.value.grantId }),
    });
  }

  const input = Schema.decodeUnknownOption(Schema.fromJsonString(CreateAgentGrant), strict)(text);
  if (Option.isNone(input))
    return problem(
      400,
      'InvalidGrant',
      'Name the agent with lower-case letters, digits and dashes, and choose 1, 3 or 7 days.',
    );
  if (input.value.propose && !proposalsEnabled)
    return problem(403, 'ProposalsDisabled', 'Agent proposals are unavailable. Refresh this page.');
  const capabilities = Bool.match(input.value.propose === true, {
    onTrue: () => [...agentCapabilities, 'propose'] as const,
    onFalse: () => agentCapabilities,
  });
  const id = hex(crypto.getRandomValues(new Uint8Array(16)));
  const token = `${tokenPrefix}${base64Url(crypto.getRandomValues(new Uint8Array(32)))}`;
  const row: ViewRow = {
    id,
    name: input.value.name,
    capabilities: Schema.encodeSync(GrantCapabilities)(capabilities),
    createdBy: session.user.id,
    createdAt: now,
    expiresAt: now + input.value.days * dayMs,
    revokedAt: null,
    lastUsedAt: null,
  };
  try {
    await db
      .prepare(
        'INSERT INTO agentGrant (id, organizationId, createdBy, name, tokenHash, capabilities, createdAt, expiresAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        row.id,
        teamId,
        row.createdBy,
        row.name,
        await hashAgentToken(token),
        row.capabilities,
        row.createdAt,
        row.expiresAt,
      )
      .run();
  } catch (error) {
    if (String(error).includes('zloz_agent_grants_full'))
      return problem(409, 'GrantsFull', 'Revoke a grant first: a team can hold ten at once.');
    throw error;
  }
  return json({ grant: viewOf(row), token });
}
