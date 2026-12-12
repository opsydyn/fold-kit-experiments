import { afterAll, beforeAll, describe, expect, test } from 'bun:test';

import { splitSqliteStatements } from '@alchemy.run/sql/SqlFile';
import type { ZlozGraph } from '@opsydyn/foldkit-zloz';
import { betterAuth } from 'better-auth';
import { getCookies } from 'better-auth/cookies';
import { makeSignature } from 'better-auth/crypto';
import { Boolean as Bool, ConfigProvider, Data, Effect, Option, Schema } from 'effect';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';

import { AgentGrantList, CreatedAgentGrant } from '../src/agent-contract';
import {
  agentAccessConfig,
  agentActorFor,
  agentMayAccess,
  handleAgentGrantRequest,
  hashAgentToken,
  resolveAgentProposer,
  resolveAgentToken,
} from '../src/agent-grants';
import { type AgentMcpService, handleAgentMcp, mcpProtocolVersions } from '../src/agent-mcp';
import { authOptions } from '../src/auth-options';
import {
  admitPeer,
  agentPresenceCapacity,
  type DiagramPeer,
  livePeers,
  presenceTtlMs,
} from '../src/presence';

type Json =
  | string
  | number
  | boolean
  | null
  | ReadonlyArray<Json>
  | { readonly [key: string]: Json };
const RpcReply = Schema.Struct({
  result: Schema.optional(Schema.Unknown),
  error: Schema.optional(Schema.Struct({ code: Schema.Number })),
});
const ToolReply = Schema.Struct({
  structuredContent: Schema.optional(Schema.Unknown),
  isError: Schema.optional(Schema.Boolean),
});
const ToolList = Schema.Struct({ tools: Schema.Array(Schema.Struct({ name: Schema.String })) });
const DiagramList = Schema.Struct({ diagrams: Schema.Array(Schema.Struct({ id: Schema.String })) });

class FixtureRejected extends Data.TaggedError('FixtureRejected')<{ message: string }> {}

const origin = 'https://zloz.test';
const secret = 'qualification-fixture-secret-never-use-in-production';
const endpoint = `${origin}/api/zloz/agents/mcp`;
const day = 86_400_000;

describe('ADR 0136 agent grants and MCP endpoint on real local D1', () => {
  const runtime = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default { fetch() { return new Response("fixture"); } }',
      compatibilityDate: '2026-11-11',
      d1Databases: ['DB'],
      cf: false,
    }),
  );
  const database = runtime.getD1Database('DB');
  const options = authOptions(origin, 'fixture-client', 'fixture-provider-secret');
  const auth = database.then(async (database) => {
    for (const filename of [
      '0001_auth.sql',
      '0002_membership_invariants.sql',
      '0003_unique_membership.sql',
      '0004_team_onboarding.sql',
      '0005_team_icons.sql',
      '0006_board_name_revision.sql',
      '0007_agent_grants.sql',
    ]) {
      const sql = await Bun.file(new URL(`../migrations/${filename}`, import.meta.url)).text();
      for (const statement of splitSqliteStatements(sql)) await database.prepare(statement).run();
    }
    return betterAuth({ ...options, database, secret });
  });

  beforeAll(async () => {
    await auth;
  });
  afterAll(async () => {
    await runtime.dispose();
  });

  const user = async (name: string) => {
    const context = await (await auth).$context;
    const created = await context.internalAdapter.createUser(
      { name, email: `${name}-${crypto.randomUUID()}@example.test`, emailVerified: true },
      { method: 'oauth', oauth: { providerId: 'google', profile: {} } },
    );
    const session = await context.internalAdapter.createSession(created.id);
    const signature = await makeSignature(session.token, secret);
    const cookie = `${getCookies(options).sessionToken.name}=${encodeURIComponent(`${session.token}.${signature}`)}`;
    return { user: created, cookie };
  };
  type Person = Awaited<ReturnType<typeof user>>;
  const team = async (owner: Person) => {
    const organization = await (
      await auth
    ).api.createOrganization({
      body: { name: 'Agent team', slug: crypto.randomUUID(), userId: owner.user.id },
    });
    if (!organization) throw new FixtureRejected({ message: 'Organization bootstrap failed' });
    return organization.id;
  };
  const join = async (teamId: string, person: Person, role: 'owner' | 'editor' | 'viewer') =>
    (await database)
      .prepare(
        'INSERT INTO member (id, organizationId, userId, role, createdAt) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(crypto.randomUUID(), teamId, person.user.id, role, Date.now())
      .run();
  const setRole = async (teamId: string, person: Person, role: string) =>
    (await database)
      .prepare('UPDATE member SET role = ? WHERE organizationId = ? AND userId = ?')
      .bind(role, teamId, person.user.id)
      .run();
  const diagram = async (teamId: string, name: string) => {
    const diagramId = crypto.randomUUID();
    await (
      await database
    )
      .prepare(
        'INSERT INTO diagramDirectory (organizationId, diagramId, name, updatedAt) VALUES (?, ?, ?, ?)',
      )
      .bind(teamId, diagramId, name, Date.now())
      .run();
    return diagramId;
  };
  const grants = async (
    teamId: string,
    person: Person,
    action: '' | 'create' | 'revoke',
    body: Json = null,
    now = Date.now(),
    proposalsEnabled = false,
  ) => {
    const headers = new Headers({ cookie: person.cookie, origin });
    const init: RequestInit = { method: 'GET', headers };
    if (action) {
      headers.set('content-type', 'application/json');
      init.method = 'POST';
      init.body = JSON.stringify(body);
    }
    return handleAgentGrantRequest(
      new Request(`${origin}/api/zloz/teams/${teamId}/agents${action ? `/${action}` : ''}`, init),
      await database,
      await auth,
      endpoint,
      now,
      proposalsEnabled,
    );
  };
  const issue = async (teamId: string, owner: Person, name = 'refactor-auth', days = 1) => {
    const response = await grants(teamId, owner, 'create', { name, days });
    expect(response.status).toBe(200);
    return Schema.decodeUnknownSync(CreatedAgentGrant)(await response.json());
  };

  test('only a team owner issues, lists and revokes grants; tokens are stored hashed', async () => {
    const owner = await user('grant-owner');
    const editor = await user('grant-editor');
    const outsider = await user('grant-outsider');
    const teamId = await team(owner);
    await join(teamId, editor, 'editor');

    const created = await issue(teamId, owner, 'refactor-auth', 3);
    expect(created.token).toMatch(/^zloz_agent_[A-Za-z0-9_-]{43}$/);
    expect(created.grant.capabilities).toEqual(['read', 'presence']);
    expect(created.grant.expiresAt - created.grant.createdAt).toBe(3 * day);
    const stored = await (
      await database
    )
      .prepare('SELECT tokenHash FROM agentGrant WHERE id = ?')
      .bind(created.grant.id)
      .first<{ tokenHash: string }>();
    expect(stored?.tokenHash).toBe(await hashAgentToken(created.token));
    expect(stored?.tokenHash).not.toContain(created.token);

    const listed = Schema.decodeUnknownSync(AgentGrantList)(
      await (await grants(teamId, owner, '')).json(),
    );
    expect(listed.endpoint).toBe(endpoint);
    expect(listed.grants.map((grant) => grant.id)).toEqual([created.grant.id]);
    expect(JSON.stringify(listed)).not.toContain(created.token);

    for (const person of [editor, outsider]) {
      expect((await grants(teamId, person, '')).status).toBe(403);
      expect((await grants(teamId, person, 'create', { name: 'x', days: 1 })).status).toBe(403);
      expect((await grants(teamId, person, 'revoke', { grantId: created.grant.id })).status).toBe(
        403,
      );
    }
    const invalid: ReadonlyArray<Json> = [
      { name: 'Has Spaces', days: 1 },
      { name: 'ok', days: 2 },
      { name: 'ok', days: 30 },
      { name: 'ok', days: 1, capabilities: ['edit'] },
    ];
    for (const body of invalid)
      expect((await grants(teamId, owner, 'create', body)).status).toBe(400);

    expect((await grants(teamId, owner, 'revoke', { grantId: created.grant.id })).status).toBe(200);
    expect((await grants(teamId, owner, 'revoke', { grantId: created.grant.id })).status).toBe(409);
    expect(await resolveAgentToken(await database, created.token, Date.now())).toEqual(
      Option.none(),
    );
  });

  test('a team holds at most ten live grants, and a grant cannot be rewritten', async () => {
    const owner = await user('capacity-owner');
    const teamId = await team(owner);
    const issued = [];
    for (let index = 0; index < 10; index += 1)
      issued.push(await issue(teamId, owner, `agent-${index}`));
    const full = await grants(teamId, owner, 'create', { name: 'one-more', days: 1 });
    expect(full.status).toBe(409);
    expect(await full.json()).toMatchObject({ code: 'GrantsFull' });
    await grants(teamId, owner, 'revoke', { grantId: issued[0]!.grant.id });
    await issue(teamId, owner, 'replacement');
    await expect(
      (await database)
        .prepare('UPDATE agentGrant SET expiresAt = expiresAt + 1 WHERE id = ?')
        .bind(issued[1]!.grant.id)
        .run(),
    ).rejects.toThrow(/zloz_agent_grant_immutable/);
  });

  test('an owner can still revoke a live proposing grant after 50 newer grants close', async () => {
    const owner = await user('history-owner');
    const teamId = await team(owner);
    const db = await database;
    const now = Date.now();
    const issued = await grants(
      teamId,
      owner,
      'create',
      { name: 'reviewer', days: 7, propose: true },
      now,
      true,
    );
    const { grant, token } = Schema.decodeUnknownSync(CreatedAgentGrant)(await issued.json());
    await grants(teamId, owner, 'create', { name: 'newer', days: 7 }, now + 1);
    const closed = db.prepare(`INSERT INTO agentGrant
      (id, organizationId, createdBy, name, tokenHash, capabilities, createdAt, expiresAt, revokedAt)
      VALUES (lower(hex(randomblob(16))), ?, ?, ?, hex(randomblob(32)), '["read","presence"]', ?, ?, ?)`);
    await db.batch(
      Array.from({ length: 50 }, (_, index) =>
        closed.bind(
          teamId,
          owner.user.id,
          `closed-${index}`,
          now + 2 + index,
          now + 3 * day,
          now + 99,
        ),
      ),
    );
    await grants(teamId, owner, 'create', { name: 'expired', days: 1 }, now + 100);
    const listedAt = now + 100 + day;
    const list = Schema.decodeUnknownSync(AgentGrantList)(
      await (await grants(teamId, owner, '', null, listedAt, true)).json(),
    );
    expect(list.grants).toHaveLength(50);
    expect(list.grants.slice(0, 4).map((item) => item.name)).toEqual([
      'newer',
      'reviewer',
      'expired',
      'closed-49',
    ]);
    const reviewer = list.grants[1];
    expect(reviewer).toEqual(grant);
    expect(Option.isSome(await resolveAgentToken(db, token, listedAt))).toBe(true);
    const revoked = await grants(teamId, owner, 'revoke', { grantId: reviewer.id }, listedAt, true);
    expect(revoked.status).toBe(200);
    expect(await resolveAgentToken(db, token, listedAt)).toEqual(Option.none());
  });

  test('ADR 0137 grants proposal access only on explicit owner opt-in', async () => {
    const owner = await user('propose-owner');
    const teamId = await team(owner);
    const editor = await user('propose-editor');
    await join(teamId, editor, 'editor');
    const now = Date.now();
    const legacyList = Schema.decodeUnknownSync(AgentGrantList)({ grants: [], endpoint });
    expect(legacyList.proposalsEnabled).toBe(false);
    const optIn = { name: 'reviewer', days: 1, propose: true };
    const create = (body: Json) => grants(teamId, owner, 'create', body, now, true);
    const result = await create(optIn);
    expect(result.status).toBe(200);
    const { token, grant } = Schema.decodeUnknownSync(CreatedAgentGrant)(await result.json());
    expect(grant.capabilities).toEqual(['read', 'presence', 'propose']);
    expect(await resolveAgentToken(await database, token, now)).toEqual(
      Option.some({
        actor: agentActorFor(grant.id),
        grantId: grant.id,
        teamId,
        name: optIn.name,
        capabilities: ['read', 'presence', 'propose'],
      }),
    );
    for (const input of [
      { name: 'regular', days: 1 },
      { ...optIn, propose: false },
    ]) {
      const ordinary = Schema.decodeUnknownSync(CreatedAgentGrant)(
        await (await create(input)).json(),
      );
      expect(ordinary.grant.capabilities).toEqual(['read', 'presence']);
    }
    expect((await grants(teamId, editor, 'create', optIn, now, true)).status).toBe(403);
    expect((await create({ ...optIn, propose: 'true' })).status).toBe(400);
    expect((await create({ ...optIn, capabilities: ['propose'] })).status).toBe(400);
    const disabled = await grants(teamId, owner, 'create', optIn);
    expect(disabled.status).toBe(403);
    expect(await disabled.json()).toMatchObject({ code: 'ProposalsDisabled' });
    for (const enabled of [false, true]) {
      const list = Schema.decodeUnknownSync(AgentGrantList)(
        await (await grants(teamId, owner, '', null, now, enabled)).json(),
      );
      expect(list.proposalsEnabled).toBe(enabled);
      expect(list.grants).toHaveLength(3);
      expect(list.grants.find((item) => item.id === grant.id)).toEqual(grant);
    }
  });

  test('ADR 0137 rechecks proposal switches, capability, actor and live creator on every decision', async () => {
    const owner = await user('proposal-author');
    const teamId = await team(owner);
    const otherTeam = await team(await user('proposal-other'));
    const db = await database;
    const regular = await issue(teamId, owner);
    const now = Date.now();
    const input = { name: 'architecture-review', days: 1, propose: true };
    const created = await grants(teamId, owner, 'create', input, now, true);
    const { grant } = Schema.decodeUnknownSync(CreatedAgentGrant)(await created.json());
    const actor = agentActorFor(grant.id);
    const expected = Option.some({ kind: 'agent' as const, grantId: grant.id, name: input.name });
    const check = () => resolveAgentProposer(db, actor, teamId, now, true);
    const on = {
      ZLOZ_AGENT_ACCESS: 'true',
      ZLOZ_DECISION_AUTHORING: 'true',
      ZLOZ_AGENT_PROPOSALS: 'true',
    };
    expect(
      Effect.runSync(agentAccessConfig.parse(ConfigProvider.fromUnknown(on))).proposalsEnabled,
    ).toBe(true);
    expect(Effect.runSync(agentAccessConfig.parse(ConfigProvider.fromUnknown({})))).toEqual({
      agentAccess: false,
      decisionAuthoring: false,
      proposalsEnabled: false,
    });
    // Reader-first rollout keeps both existing switches on and omits the new one.
    const reader = ConfigProvider.fromUnknown({
      ZLOZ_AGENT_ACCESS: 'true',
      ZLOZ_DECISION_AUTHORING: 'true',
    });
    expect(Effect.runSync(agentAccessConfig.parse(reader))).toEqual({
      agentAccess: true,
      decisionAuthoring: true,
      proposalsEnabled: false,
    });
    for (const flag of Object.keys(on)) {
      const provider = ConfigProvider.fromUnknown({ ...on, [flag]: 'false' });
      const { proposalsEnabled } = Effect.runSync(agentAccessConfig.parse(provider));
      expect(proposalsEnabled).toBe(false);
      expect(await resolveAgentProposer(db, actor, teamId, now, proposalsEnabled)).toEqual(
        Option.none(),
      );
      expect((await grants(teamId, owner, 'create', input, now, proposalsEnabled)).status).toBe(
        403,
      );
    }
    expect(await check()).toEqual(expected);
    expect(await agentMayAccess(db, actor, teamId, true, now)).toBe(false);
    await expect(
      db
        .prepare('UPDATE agentGrant SET capabilities = ? WHERE id = ?')
        .bind('["read","presence","propose"]', regular.grant.id)
        .run(),
    ).rejects.toThrow(/zloz_agent_grant_immutable/);
    for (const denied of [
      agentActorFor(regular.grant.id),
      { ...actor, userId: owner.user.id },
      { ...actor, sessionId: 'person' },
    ]) {
      expect(await resolveAgentProposer(db, denied, teamId, now, true)).toEqual(Option.none());
    }
    expect(await resolveAgentProposer(db, actor, otherTeam, now, true)).toEqual(Option.none());
    expect(await resolveAgentProposer(db, actor, teamId, grant.expiresAt, true)).toEqual(
      Option.none(),
    );
    const successor = await user('proposal-successor');
    await join(teamId, successor, 'owner');
    await setRole(teamId, owner, 'viewer');
    expect(await check()).toEqual(Option.none());
    await setRole(teamId, owner, 'editor');
    expect(await check()).toEqual(expected);
    const revoked = await grants(teamId, successor, 'revoke', { grantId: grant.id });
    expect(revoked.status).toBe(200);
    expect(await check()).toEqual(Option.none());
  });

  test('a token resolves only while its grant is live and its creator can still edit', async () => {
    const owner = await user('resolve-owner');
    const teamId = await team(owner);
    const otherTeam = await team(await user('resolve-other'));
    const db = await database;
    const { grant, token } = await issue(teamId, owner);
    const now = Date.now();

    const agent = await resolveAgentToken(db, token, now);
    expect(agent).toEqual(
      Option.some({
        grantId: grant.id,
        teamId,
        name: 'refactor-auth',
        capabilities: ['read', 'presence'],
        actor: agentActorFor(grant.id),
      }),
    );
    // A randomly issued token can already end in A. Always change the last character.
    const suffix = Bool.match(token.endsWith('A'), { onTrue: () => 'E', onFalse: () => 'A' });
    const altered = token.slice(0, -1) + suffix;
    expect(altered).not.toBe(token);
    expect(await resolveAgentToken(db, altered, now)).toEqual(Option.none());
    expect(await resolveAgentToken(db, 'zloz_agent_short', now)).toEqual(Option.none());
    expect(await resolveAgentToken(db, token, grant.expiresAt)).toEqual(Option.none());

    const actor = agentActorFor(grant.id);
    expect(await agentMayAccess(db, actor, teamId, false, now)).toBe(true);
    expect(await agentMayAccess(db, actor, teamId, true, now)).toBe(false);
    expect(await agentMayAccess(db, actor, otherTeam, false, now)).toBe(false);
    expect(await agentMayAccess(db, actor, teamId, false, grant.expiresAt)).toBe(false);
    expect(
      await agentMayAccess(db, { userId: owner.user.id, sessionId: 'person' }, teamId, false, now),
    ).toBe(false);
    expect(
      await agentMayAccess(
        db,
        { userId: 'agent_someone-else', sessionId: actor.sessionId },
        teamId,
        false,
        now,
      ),
    ).toBe(false);

    // Demoting the grant's creator to viewer suspends the grant; restoring them revives it.
    await join(teamId, await user('resolve-second-owner'), 'owner');
    await setRole(teamId, owner, 'viewer');
    expect(await resolveAgentToken(db, token, now)).toEqual(Option.none());
    expect(await agentMayAccess(db, actor, teamId, false, now)).toBe(false);
    await setRole(teamId, owner, 'owner');
    expect(Option.isSome(await resolveAgentToken(db, token, now))).toBe(true);
  });

  test('presence keeps places for people when agents fill their share', () => {
    const now = 1_000_000;
    const peer = (id: string, kind: DiagramPeer['kind']): Omit<DiagramPeer, 'seenAt'> => ({
      connectionId: id,
      actorId: `${kind}-${id}`,
      name: id,
      kind,
      status: kind === 'agent' ? 'working' : null,
      selection: [],
      cursor: null,
    });
    let peers = new Map<string, DiagramPeer>();
    for (let index = 0; index < agentPresenceCapacity + 2; index += 1)
      peers = admitPeer(peers, peer(`a${index}`, 'agent'), now);
    expect(livePeers(peers, now).filter((item) => item.kind === 'agent')).toHaveLength(
      agentPresenceCapacity,
    );
    peers = admitPeer(peers, peer('p1', 'person'), now);
    expect(livePeers(peers, now).some((item) => item.name === 'p1')).toBe(true);
    // A known agent refreshes in place; expired peers leave.
    peers = admitPeer(peers, peer('a0', 'agent'), now + 1);
    expect(peers.size).toBe(agentPresenceCapacity + 1);
    peers = admitPeer(peers, peer('p2', 'person'), now + presenceTtlMs + 1);
    expect(livePeers(peers, now + presenceTtlMs + 1).map((item) => item.name)).toEqual(['p2']);
  });

  test('the MCP endpoint serves a live grant its own team, refusing cookies and strangers', async () => {
    const owner = await user('mcp-owner');
    const teamId = await team(owner);
    const outsiderTeam = await team(await user('mcp-outsider'));
    const visible = await diagram(teamId, 'Payments platform');
    const hidden = await diagram(outsiderTeam, 'Someone else');
    const { grant, token } = await issue(teamId, owner, 'billing-sync');
    const db = await database;
    const graph: ZlozGraph = { nodes: [], edges: [] };
    const reads: Array<{ userId: string; diagramId: string }> = [];
    let presence = new Map<string, DiagramPeer>();
    let admitted = true;
    let touched = 0;
    const service: AgentMcpService = {
      enabled: true,
      origin,
      resolve: (bearer) => resolveAgentToken(db, bearer, Date.now()),
      admit: async () => admitted,
      touch: () => {
        touched += 1;
      },
      diagrams: async (scope) =>
        (
          await db
            .prepare(
              'SELECT diagramId AS id, name, updatedAt FROM diagramDirectory WHERE organizationId = ?',
            )
            .bind(scope)
            // oxlint-disable-next-line linteffect/no-raw-time-domain-field -- D1 boundary: the directory's epoch-millisecond recency column, as the Worker reads it.
            .all<{ id: string; name: string; updatedAt: number }>()
        ).results,
      graph: async (actor, target) => {
        expect(await agentMayAccess(db, actor, target.teamId, false, Date.now())).toBe(true);
        reads.push({ userId: actor.userId, diagramId: target.diagramId });
        return graph;
      },
      peers: async () => livePeers(presence, Date.now()),
      heartbeat: async (_target, peer) => {
        presence = admitPeer(presence, peer, Date.now());
        return livePeers(presence, Date.now());
      },
    };
    let id = 0;
    const post = (
      body: Json,
      headers: Readonly<Record<string, string>> = { authorization: `Bearer ${token}` },
    ) =>
      handleAgentMcp(
        new Request(endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json', ...headers },
          body: JSON.stringify(body),
        }),
        service,
      );
    const rpc = async (method: string, params: Json = {}) => {
      id += 1;
      const response = await post({ jsonrpc: '2.0', id, method, params });
      expect(response.status).toBe(200);
      return Schema.decodeUnknownSync(RpcReply)(await response.json());
    };
    const call = async (name: string, args: Json) =>
      Schema.decodeUnknownSync(ToolReply)(
        (await rpc('tools/call', { name, arguments: args })).result,
      );

    expect((await handleAgentMcp(new Request(endpoint), service)).status).toBe(405);
    expect(
      (
        await handleAgentMcp(new Request(endpoint, { method: 'POST' }), {
          ...service,
          enabled: false,
        })
      ).status,
    ).toBe(404);
    const ping = { jsonrpc: '2.0', id: 0, method: 'ping' };
    const anonymous = await post(ping, {});
    expect(anonymous.status).toBe(401);
    expect(anonymous.headers.get('www-authenticate')).toContain('Bearer');
    expect((await post(ping, { cookie: owner.cookie })).status).toBe(400);
    expect(
      (await post(ping, { cookie: owner.cookie, authorization: `Bearer ${token}` })).status,
    ).toBe(400);
    expect(
      (await post(ping, { origin: 'https://evil.test', authorization: `Bearer ${token}` })).status,
    ).toBe(403);
    expect(
      (await post(ping, { 'mcp-protocol-version': '1999-01-01', authorization: `Bearer ${token}` }))
        .status,
    ).toBe(400);
    expect((await post([ping])).status).toBe(400);
    expect((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202);

    const initialized = await rpc('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '1' },
    });
    expect(initialized.result).toMatchObject({
      protocolVersion: '2025-06-18',
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'zloz' },
    });
    expect((await rpc('initialize', { protocolVersion: '2099-01-01' })).result).toMatchObject({
      protocolVersion: mcpProtocolVersions[0],
    });
    const tools = Schema.decodeUnknownSync(ToolList)((await rpc('tools/list')).result);
    expect(tools.tools.map((tool) => tool.name)).toEqual([
      'list_diagrams',
      'read_diagram',
      'read_presence',
      'announce_presence',
    ]);
    expect((await rpc('resources/list')).error?.code).toBe(-32601);
    expect((await rpc('tools/call', { name: 'edit_diagram', arguments: {} })).error?.code).toBe(
      -32602,
    );

    const listed = Schema.decodeUnknownSync(DiagramList)(
      (await call('list_diagrams', {})).structuredContent,
    );
    expect(listed.diagrams.map((item) => item.id)).toEqual([visible]);
    expect((await call('read_diagram', { diagramId: hidden })).isError).toBe(true);
    expect((await call('read_diagram', { diagramId: visible, extra: true })).isError).toBe(true);
    expect((await call('read_diagram', { diagramId: visible })).structuredContent).toEqual({
      diagramId: visible,
      name: 'Payments platform',
      graph,
    });
    expect(reads).toEqual([{ userId: `agent_${grant.id}`, diagramId: visible }]);

    const announced = await call('announce_presence', {
      diagramId: visible,
      focus: ['private-worker', 'private-worker', 'room-do'],
      status: '  Changing the socket close  ',
    });
    expect(announced.structuredContent).toEqual({
      peers: [
        {
          name: 'billing-sync',
          kind: 'agent',
          status: 'Changing the socket close',
          focus: ['private-worker', 'room-do'],
        },
      ],
    });
    expect([...presence.values()][0]).toMatchObject({
      actorId: `agent_${grant.id}`,
      connectionId: grant.id,
      cursor: null,
    });
    expect((await call('read_presence', { diagramId: visible })).structuredContent).toEqual(
      announced.structuredContent,
    );
    expect(
      (await call('announce_presence', { diagramId: visible, focus: [], status: 'x'.repeat(141) }))
        .isError,
    ).toBe(true);
    expect(touched).toBeGreaterThan(0);

    admitted = false;
    expect((await post(ping)).status).toBe(429);
    admitted = true;

    await grants(teamId, owner, 'revoke', { grantId: grant.id });
    expect((await post(ping)).status).toBe(401);
  });
});
