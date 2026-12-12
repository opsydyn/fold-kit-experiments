import { expect, test } from 'bun:test';
import assert from 'node:assert/strict';

import * as Domain from '@alchemy.run/domain';
import { parseOperationRequest } from '@opsydyn/foldkit-zloz';
import { Boolean as Bool, Effect, Layer, Match, Schema } from 'effect';

import {
  DiagramAccessDenied,
  makeDiagramDomain,
  type DiagramDomain,
  type DiagramHost,
} from '../src/collaboration';
import {
  isAgentProposalBy,
  parseRelationshipDecisionRequest,
  RelationshipDecisionsSchema,
} from '../src/relationship-decision';
import { DiagramFrameSchema } from '../src/session';
import wire from './fixtures/relationship-decision-v1.json';

const { target, document } = Schema.decodeUnknownSync(DiagramFrameSchema)(wire.historicalFrame);
const agent = { userId: 'agent-a', sessionId: 'a' } as const;
const peer = { userId: 'agent-b', sessionId: 'b' } as const;
const alice = { userId: 'alice', sessionId: 'owner' };
const bob = { userId: 'bob', sessionId: 'editor' };
const author = { kind: 'agent', grantId: 'a', name: 'claude' } as const;
const proposal = { ...wire.expectedProposed, requestedBy: agent.userId, proposer: author };
const json = Schema.encodeSync(Schema.fromJsonString(Schema.Json));
const share = (id = '1', content = wire.shareRequest.command.draft.content) =>
  parseRelationshipDecisionRequest(
    json({
      ...wire.shareRequest,
      operationId: 'decision-share-' + id,
      command: {
        ...wire.shareRequest.command,
        proposalId: 'proposal-' + id,
        draft: { kind: 'manual', content },
      },
    }),
  );
const withdraw = (id = '1') =>
  ({
    version: 1,
    operationId: 'withdraw-' + id,
    command: { type: 'WithdrawProposal', proposalId: 'proposal-' + id, revision: 1 },
  }) as const;
const accept = parseRelationshipDecisionRequest(json(wire.acceptRequest));
const rename = parseOperationRequest(json(wire.graphScenarios.changedEvidence.request));
const denied = { _tag: 'Failure', failure: { _tag: 'DiagramAccessDenied' } };
const refusal = Effect.fail(new DiagramAccessDenied());
const access = Bool.match({ onTrue: () => Effect.void, onFalse: () => refusal });
const people: DiagramHost = {
  authorize: (actor, resource, edit) =>
    access(
      resource.teamId === target.teamId &&
        (!edit || [alice.userId, bob.userId].includes(actor.userId)),
    ),
  authorizeRecovery: (actor) => access(actor.userId === alice.userId),
};
const authorizeProposal: NonNullable<DiagramHost['authorizeProposal']> = (actor, resource) => {
  const manual = Effect.map(
    people.authorize(actor, resource, true),
    () => ({ kind: 'manual' }) as const,
  );
  return Match.value({ actor, teamId: resource.teamId }).pipe(
    Match.when({ actor: agent, teamId: target.teamId }, () =>
      Effect.succeed({ kind: 'agent', grantId: 'a', name: 'claude' } as const),
    ),
    Match.when({ actor: peer, teamId: target.teamId }, () =>
      Effect.succeed({ kind: 'agent', grantId: 'b', name: 'other' } as const),
    ),
    Match.orElse(() => manual),
  );
};
const withAgents = { ...people, authorizeProposal };

const initializeRoom = Effect.fnUntraced(function* (domain: DiagramDomain) {
  const room = yield* domain.runtime;
  yield* room.initialize(alice, target, 'init', document.graph);
  return room;
});

function fixture(host: DiagramHost) {
  const domain = makeDiagramDomain(host);
  const layer = domain.model.layer(domain.handlers).pipe(Layer.provide(Domain.InMemory));
  return { provide: Effect.provide(layer), runtime: initializeRoom(domain) };
}

test('a caller cannot supply a proposer or pass an agent draft', () => {
  const { command } = wire.shareRequest;
  for (const altered of [
    { ...command, proposer: author },
    { ...command, draft: { ...command.draft, proposer: author } },
    { ...command, draft: { ...command.draft, ...author } },
  ]) {
    expect(() =>
      parseRelationshipDecisionRequest(json({ ...wire.shareRequest, command: altered })),
    ).toThrow();
  }
});

test('a record belongs to an agent only when both its grant and actor match', () => {
  const [record] = Schema.decodeUnknownSync(RelationshipDecisionsSchema)([proposal]);
  assert.ok(record);
  expect(isAgentProposalBy(record, agent.userId, 'a')).toBe(true);
  expect(isAgentProposalBy(record, agent.userId, 'b')).toBe(false);
  expect(isAgentProposalBy(record, peer.userId, 'a')).toBe(false);
});

test('readers include archived proposals in the agent budget', () => {
  const archive = Array.from({ length: 8 }, (_, i) => ({
    ...proposal,
    proposalId: 'archived-' + i,
    status: 'withdrawn',
    withdrawnBy: 'bob',
  }));
  expect(Schema.is(RelationshipDecisionsSchema)([...archive, wire.expectedProposed])).toBe(true);
  expect(Schema.is(RelationshipDecisionsSchema)([...archive, proposal])).toBe(false);
});

test('hosts without a proposal hook retain manual provenance and the edit check', async () => {
  const { provide, runtime } = fixture(people);
  await Effect.runPromise(
    Effect.gen(function* () {
      const room = yield* runtime;
      expect(
        yield* Effect.result(room.saveRelationshipDecision(agent, target, share())),
      ).toMatchObject(denied);
      expect<unknown>(yield* room.saveRelationshipDecision(alice, target, share())).toEqual({
        status: 'recorded',
        record: wire.expectedProposed,
      });
    }).pipe(provide, Effect.scoped),
  );
});

test('a grant can share and read its recorded provenance immediately, only a person can accept', async () => {
  const { provide, runtime } = fixture(withAgents);
  await Effect.runPromise(
    Effect.gen(function* () {
      const room = yield* runtime;
      const saved = yield* room.checkpoint(alice, target);
      assert.ok(saved);
      const first = yield* room.saveRelationshipDecision(agent, target, share());
      expect<unknown>(first).toEqual({ status: 'recorded', record: proposal });
      expect(yield* room.saveRelationshipDecision(agent, target, share())).toEqual(first);
      expect(yield* room.saveRelationshipDecision(agent, target, share('2'))).toEqual({
        status: 'rejected',
        code: 'RelationshipAlreadyAssigned',
      });
      expect<unknown>(yield* room.readRelationship(agent, target, 'ab')).toEqual({
        context: proposal.context,
        contextFingerprint: proposal.contextFingerprint,
        record: proposal,
      });
      expect(yield* room.readRelationship(agent, target, 'none')).toBeNull();
      const elsewhere = { ...target, teamId: 'elsewhere' };
      expect(yield* Effect.result(room.readRelationship(agent, elsewhere, 'ab'))).toMatchObject(
        denied,
      );
      expect(
        yield* Effect.result(room.saveRelationshipDecision(agent, elsewhere, share())),
      ).toMatchObject(denied);
      expect(
        yield* Effect.result(room.saveRelationshipDecision(agent, target, accept)),
      ).toMatchObject(denied);
      expect(yield* Effect.result(room.execute(agent, target, rename))).toMatchObject(denied);
      expect(yield* Effect.result(room.recover(agent, target, 'restore', 0, saved))).toMatchObject(
        denied,
      );
      const accepted = { ...proposal, status: 'accepted', acceptedBy: bob.userId };
      expect<unknown>(yield* room.saveRelationshipDecision(bob, target, accept)).toEqual({
        status: 'recorded',
        record: accepted,
      });
      expect<unknown>((yield* room.readRelationship(agent, target, 'ab'))?.record).toEqual(
        accepted,
      );
      expect(yield* room.read(alice, target)).toEqual(document);
    }).pipe(provide, Effect.scoped),
  );
});

test('editors can reject agent proposals but only the requester or owner may withdraw a human proposal', async () => {
  const { provide, runtime } = fixture(withAgents);
  await Effect.runPromise(
    Effect.gen(function* () {
      const room = yield* runtime;
      yield* room.saveRelationshipDecision(agent, target, share());
      expect(
        yield* Effect.result(room.saveRelationshipDecision(peer, target, withdraw())),
      ).toMatchObject(denied);
      expect<unknown>(yield* room.saveRelationshipDecision(bob, target, withdraw())).toEqual({
        status: 'recorded',
        record: { ...proposal, status: 'withdrawn', withdrawnBy: bob.userId },
      });
      expect((yield* room.readRelationship(agent, target, 'ab'))?.record).toBeNull();
      expect(yield* room.saveRelationshipDecision(alice, target, share('2'))).toMatchObject({
        status: 'recorded',
        record: { requestedBy: 'alice', proposer: { kind: 'manual' } },
      });
      expect(
        yield* Effect.result(room.saveRelationshipDecision(bob, target, withdraw('2'))),
      ).toMatchObject(denied);
      expect(
        yield* Effect.result(room.saveRelationshipDecision(agent, target, withdraw('2'))),
      ).toMatchObject(denied);
      expect(yield* room.saveRelationshipDecision(alice, target, withdraw('2'))).toMatchObject({
        status: 'recorded',
        record: { status: 'withdrawn', withdrawnBy: 'alice' },
      });
      expect(yield* room.read(bob, target)).toEqual(document);
    }).pipe(provide, Effect.scoped),
  );
});

test('a diagram counts withdrawn agent records across grants and retains space for a person', async () => {
  const { provide, runtime } = fixture(withAgents);
  await Effect.runPromise(
    Effect.gen(function* () {
      const room = yield* runtime;
      const authors = [agent, peer, agent, peer, agent, peer, agent, peer];
      for (const [index, proposer] of authors.entries()) {
        const id = String(index + 1);
        expect(yield* room.saveRelationshipDecision(proposer, target, share(id))).toMatchObject({
          status: 'recorded',
          record: { status: 'proposed', requestedBy: proposer.userId },
        });
        expect(yield* room.saveRelationshipDecision(proposer, target, withdraw(id))).toMatchObject({
          status: 'recorded',
          record: { status: 'withdrawn', withdrawnBy: proposer.userId },
        });
      }
      expect(yield* room.saveRelationshipDecision(agent, target, share('9'))).toEqual({
        status: 'rejected',
        code: 'DecisionCapacity',
      });
      expect(yield* room.saveRelationshipDecision(bob, target, share('9'))).toMatchObject({
        status: 'recorded',
        record: { proposer: { kind: 'manual' }, status: 'proposed' },
      });
    }).pipe(provide, Effect.scoped),
  );
});

test('large agent proposals leave a full 8 KiB record and its separator for a human', async () => {
  const { provide, runtime } = fixture(withAgents);
  const large = (id: string, questionBytes: number) =>
    share(id, {
      statement: 'a'.repeat(512),
      rationale: 'r'.repeat(2_048),
      evidence: Array.from({ length: 3 }, () => ({ kind: 'excerpt', text: 'é'.repeat(400) })),
      openQuestion: 'q'.repeat(questionBytes),
    });
  await Effect.runPromise(
    Effect.gen(function* () {
      const room = yield* runtime;
      // Each withdrawn record occupies 5,760 UTF-8 bytes in this wire fixture.
      for (const id of ['1', '2', '3']) {
        expect((yield* room.saveRelationshipDecision(agent, target, large(id, 52))).status).toBe(
          'recorded',
        );
        expect((yield* room.saveRelationshipDecision(agent, target, withdraw(id))).status).toBe(
          'recorded',
        );
      }
      // With the terminal actor reserved these arrays are 24,576 and 24,575 bytes.
      expect(yield* room.saveRelationshipDecision(agent, target, large('4', 54))).toMatchObject({
        status: 'rejected',
        code: 'DecisionCapacity',
      });
      expect((yield* room.saveRelationshipDecision(agent, target, large('5', 53))).status).toBe(
        'recorded',
      );
      expect((yield* room.saveRelationshipDecision(agent, target, withdraw('5'))).status).toBe(
        'recorded',
      );
      // The corresponding manual record with its terminal actor occupies exactly 8,192 bytes.
      expect((yield* room.saveRelationshipDecision(bob, target, large('6', 988))).status).toBe(
        'recorded',
      );
    }).pipe(provide, Effect.scoped),
  );
});

test('the aggregate rechecks a grant lost between initial authorization and the decision', async () => {
  const permits = [withAgents.authorizeProposal(agent, target)];
  const { provide, runtime } = fixture({
    ...withAgents,
    authorizeProposal: () => permits.shift() ?? refusal,
  });
  await Effect.runPromise(
    Effect.gen(function* () {
      const room = yield* runtime;
      expect(
        yield* Effect.result(room.saveRelationshipDecision(agent, target, share())),
      ).toMatchObject(denied);
      expect((yield* room.readRelationship(alice, target, 'ab'))?.record).toBeNull();
    }).pipe(provide, Effect.scoped),
  );
});

test('revocation blocks replay of a cached proposal and a changed context blocks human acceptance', async () => {
  let revoked = false;
  const { provide, runtime } = fixture({
    ...withAgents,
    authorizeProposal: (actor, resource) =>
      Bool.match(revoked, {
        onTrue: () => refusal,
        onFalse: () => withAgents.authorizeProposal(actor, resource),
      }),
  });
  await Effect.runPromise(
    Effect.gen(function* () {
      const room = yield* runtime;
      const saved = yield* room.checkpoint(alice, target);
      assert.ok(saved);
      yield* room.saveRelationshipDecision(agent, target, share());
      revoked = true;
      expect(
        yield* Effect.result(room.saveRelationshipDecision(agent, target, share())),
      ).toMatchObject(denied);
      yield* room.execute(alice, target, rename);
      expect(yield* room.saveRelationshipDecision(bob, target, accept)).toEqual({
        status: 'rejected',
        code: 'ContextChanged',
      });
      expect((yield* room.readRelationship(bob, target, 'ab'))?.contextFingerprint).toBe(
        wire.graphScenarios.changedEvidence.expectedFingerprint,
      );
      yield* room.recover(alice, target, 'restore', 1, saved);
      const review = yield* room.readRelationship(bob, target, 'ab');
      expect(review?.contextFingerprint).toBe(
        wire.graphScenarios.recoveredGraph.expectedFingerprint,
      );
      expect<unknown>(review?.record).toEqual(proposal);
      expect(
        yield* room.saveRelationshipDecision(bob, target, {
          ...accept,
          operationId: 'review-after-recovery',
        }),
      ).toEqual({ status: 'rejected', code: 'ContextChanged' });
    }).pipe(provide, Effect.scoped),
  );
});
