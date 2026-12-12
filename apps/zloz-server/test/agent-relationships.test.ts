import { expect, test } from 'bun:test';

import {
  RelationshipDecisionsSchema,
  type RelationshipDecisionRequest,
} from '@opsydyn/foldkit-zloz-alchemy/relationship-decision';
import { Boolean as Bool, Option, Schema } from 'effect';

import wire from '../../../packages/foldkit-zloz-alchemy/test/fixtures/relationship-decision-v1.json';
import { agentActorFor, type AgentPrincipal } from '../src/agent-grants';
import { handleAgentMcp, type AgentMcpService } from '../src/agent-mcp';

const grantId = 'a'.repeat(32);
const actor = agentActorFor(grantId);
const { diagramId } = wire.historicalFrame.target;
const agent: AgentPrincipal = {
  actor,
  grantId,
  teamId: 'team-a',
  name: 'reviewer',
  capabilities: ['read', 'presence', 'propose'],
};
const [human] = Schema.decodeUnknownSync(RelationshipDecisionsSchema)([wire.expectedProposed]);
const { context, contextFingerprint, content, relationshipId } = human;
const selection = { diagramId, relationshipId };
const share = { ...selection, contextFingerprint, content };
const proposals = [
  'read_relationship',
  'propose_relationship_decision',
  'withdraw_relationship_decision',
];
const responseSchema = Schema.Struct({
  error: Schema.optional(Schema.Struct({ code: Schema.Number })),
  result: Schema.optional(
    Schema.Struct({
      tools: Schema.optional(Schema.Array(Schema.Struct({ name: Schema.String }))),
      structuredContent: Schema.optional(Schema.Unknown),
      isError: Schema.optional(Schema.Boolean),
      content: Schema.optional(Schema.Array(Schema.Struct({ text: Schema.String }))),
    }),
  ),
});

function client(enabled = true, principal = agent) {
  const reviews = new Map([[relationshipId, { context, contextFingerprint, record: human }]]);
  const reads: string[] = [];
  const writes: RelationshipDecisionRequest[] = [];
  const service: AgentMcpService = {
    enabled: true,
    origin: 'https://zloz.test',
    resolve: async () => Option.some(principal),
    admit: async () => true,
    touch: () => {},
    diagrams: async (team) => {
      expect(team).toBe(agent.teamId);
      return [{ id: diagramId, name: 'Board', updatedAt: 1 }];
    },
    graph: async () => null,
    peers: async () => [],
    heartbeat: async () => [],
    proposals: Bool.match(enabled, {
      onTrue: () => ({
        read: async (who, target, id) => {
          reads.push(id);
          expect(who).toEqual(actor);
          expect(target).toEqual({ diagramId, teamId: 'team-a' });
          return reviews.get(id) ?? null;
        },
        save: async (who, target, request) => {
          writes.push(request);
          expect(who).toEqual(actor);
          expect(target).toEqual({ diagramId, teamId: 'team-a' });
          return { status: 'rejected', code: 'ContextChanged' };
        },
      }),
      onFalse: () => undefined,
    }),
  };
  const rpc = async (method: string, params: Schema.Json) => {
    const response = await handleAgentMcp(
      new Request('https://zloz.test/api/zloz/agents/mcp', {
        method: 'POST',
        headers: { authorization: 'Bearer test', 'content-type': 'application/json' },
        body: Schema.encodeSync(Schema.fromJsonString(Schema.Json))({
          jsonrpc: '2.0',
          id: 1,
          method,
          params,
        }),
      }),
      service,
    );
    expect(response.status).toBe(200);
    return Schema.decodeUnknownSync(responseSchema)(await response.json());
  };
  return {
    reads,
    writes,
    tools: async () => (await rpc('tools/list', {})).result?.tools?.map((tool) => tool.name),
    call: (name: string, args: Schema.Json) => rpc('tools/call', { name, arguments: args }),
  };
}

test('proposal tools require the enabled host and an opted-in grant on discovery and invocation', async () => {
  for (const disabled of [
    client(false),
    client(true, { ...agent, capabilities: ['read', 'presence'] }),
  ]) {
    expect(await disabled.tools()).toEqual([
      'list_diagrams',
      'read_diagram',
      'read_presence',
      'announce_presence',
    ]);
    for (const name of proposals)
      expect((await disabled.call(name, share)).error?.code).toBe(-32602);
    expect(disabled.reads).toEqual([]);
    expect(disabled.writes).toEqual([]);
  }
  const enabled = client();
  expect((await enabled.tools())?.slice(4)).toEqual(proposals);
  expect((await enabled.call('accept_relationship_decision', share)).error?.code).toBe(-32602);
});

test('relationship reads expose the current edge and endpoints without another author’s record or recovery metadata', async () => {
  const { call, reads } = client();
  expect((await call('read_relationship', selection)).result?.structuredContent).toEqual({
    context: { relationship: context.relationship, source: context.source, target: context.target },
    contextFingerprint,
    record: null,
  });
  expect(
    (await call('read_relationship', { ...selection, relationshipId: 'missing' })).result?.isError,
  ).toBe(true);
  expect(reads).toEqual([relationshipId, 'missing']);
});

test('invalid, spoofed and cross-team arguments cannot reach the aggregate', async () => {
  const { call, reads, writes } = client();
  for (const args of [
    { ...share, diagramId: 'another-team' },
    { ...share, teamId: 'another-team' },
    { ...share, proposer: { kind: 'manual' } },
    { ...share, proposalId: 'mine' },
    { ...share, actorId: 'alice' },
    { ...share, contextFingerprint: 'bad' },
    { ...share, relationshipId: 'é'.repeat(129) },
    { ...share, content: { ...content, statement: 'é'.repeat(257) } },
    {
      ...share,
      content: { ...content, evidence: Array(4).fill({ kind: 'excerpt', text: 'claim' }) },
    },
    {
      ...share,
      content: { ...content, evidence: [{ kind: 'excerpt', text: 'claim', verified: true }] },
    },
  ])
    expect((await call('propose_relationship_decision', args)).result?.isError).toBe(true);
  expect(
    (await call('read_relationship', { ...selection, actorId: 'spoof' })).result?.isError,
  ).toBe(true);
  expect(
    (await call('withdraw_relationship_decision', { diagramId, proposalId: 'p', revision: 2 }))
      .result?.isError,
  ).toBe(true);
  expect(reads).toEqual([]);
  expect(writes).toEqual([]);
});

test('admitted calls send the exact reviewed content with fresh server IDs and return the aggregate rejection', async () => {
  const { call, writes } = client();
  for (let attempt = 0; attempt < 2; attempt++) {
    const { result } = await call('propose_relationship_decision', share);
    expect(result?.isError).toBe(true);
    expect(result?.content?.[0]?.text).toContain('ContextChanged');
  }
  expect(writes).toHaveLength(2);
  expect(writes[0]).toEqual({
    version: 1,
    operationId: expect.any(String),
    command: {
      type: 'ShareProposal',
      proposalId: expect.any(String),
      relationshipId,
      contextFingerprint,
      draft: { kind: 'manual', content },
    },
  });
  expect(writes[0]?.operationId).not.toBe(writes[1]?.operationId);
  expect(writes[0]?.command.proposalId).not.toBe(writes[1]?.command.proposalId);
  await call('withdraw_relationship_decision', { diagramId, proposalId: 'my-proposal' });
  expect(writes[2]?.command).toEqual({
    type: 'WithdrawProposal',
    proposalId: 'my-proposal',
    revision: 1,
  });
});
