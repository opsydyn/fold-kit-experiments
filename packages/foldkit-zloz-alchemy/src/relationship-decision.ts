import {
  canonicalOperationValue,
  isEdgeArchitecture,
  isNodeArchitecture,
  type ZlozGraph,
} from '@opsydyn/foldkit-zloz';
import { Option, Schema } from 'effect';

import { sha256Text } from './digest';

export const decisionRecordLimit = 8_192;
const arrayByteLimit = 32_768;
// A new agent proposal must leave room for a full human record and the JSON array comma.
const shareByteLimit = { manual: arrayByteLimit, agent: arrayByteLimit - decisionRecordLimit - 1 };
const recordCountLimit = 32;
const agentRecordLimit = 8;
const bytes = (text: string) => new TextEncoder().encode(text).byteLength;
const boundedText = (max: number) =>
  Schema.String.pipe(
    Schema.check(Schema.makeFilter((text) => text.trim() !== '' && bytes(text) <= max)),
  );
const Identifier = Schema.String.pipe(Schema.check(Schema.isPattern(/^[A-Za-z0-9_-]{1,128}$/)));
const ActorId = Schema.String.pipe(Schema.check(Schema.isMinLength(1), Schema.isMaxLength(256)));
export const RelationshipId = boundedText(256);
export const ContextFingerprint = Schema.String.pipe(
  Schema.check(Schema.isPattern(/^[a-f0-9]{64}$/)),
);
const Counter = Schema.Number.pipe(
  Schema.check(
    Schema.isInt(),
    Schema.isGreaterThanOrEqualTo(0),
    Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER),
  ),
);
export const RelationshipDecisionContentSchema = Schema.Struct({
  statement: boundedText(512),
  rationale: boundedText(2_048),
  evidence: Schema.Array(
    Schema.Struct({ kind: Schema.Literal('excerpt'), text: boundedText(1_024) }),
  ).pipe(Schema.check(Schema.isMaxLength(3))),
  openQuestion: Schema.NullOr(boundedText(1_024)),
});

const Share = Schema.Struct({
  type: Schema.Literal('ShareProposal'),
  proposalId: Identifier,
  relationshipId: RelationshipId,
  contextFingerprint: ContextFingerprint,
  draft: Schema.Struct({
    kind: Schema.Literal('manual'),
    content: RelationshipDecisionContentSchema,
  }),
});
const Review = {
  proposalId: Identifier,
  revision: Counter.pipe(Schema.check(Schema.isGreaterThan(0))),
};
export const RelationshipDecisionRequestSchema = Schema.Struct({
  version: Schema.Literal(1),
  operationId: Identifier,
  command: Schema.Union([
    Share,
    Schema.Struct({ type: Schema.Literal('AcceptProposal'), ...Review }),
    Schema.Struct({ type: Schema.Literal('WithdrawProposal'), ...Review }),
  ]),
});
export type RelationshipDecisionRequest = typeof RelationshipDecisionRequestSchema.Type;
export const parseRelationshipDecisionRequest = Schema.decodeUnknownSync(
  Schema.fromJsonString(RelationshipDecisionRequestSchema),
  { onExcessProperty: 'error' },
);

const Endpoint = Schema.Struct({
  nodeId: boundedText(256),
  portId: boundedText(256),
  label: Schema.String,
  architecture: Schema.NullOr(Schema.Unknown.pipe(Schema.refine(isNodeArchitecture))),
});
export const RelationshipContextSchema = Schema.Struct({
  recoveryVersion: Counter,
  relationship: Schema.Struct({
    id: RelationshipId,
    label: Schema.NullOr(Schema.String),
    architecture: Schema.NullOr(Schema.Unknown.pipe(Schema.refine(isEdgeArchitecture))),
  }),
  source: Endpoint,
  target: Endpoint,
});
type BoundContext = typeof RelationshipContextSchema.Type;
const Manual = Schema.Struct({ kind: Schema.Literal('manual') });
const Agent = Schema.Struct({
  kind: Schema.Literal('agent'),
  grantId: Identifier,
  name: Schema.String.pipe(Schema.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{0,39}$/))),
});
/** A host binds new proposals to a person or a verified agent grant (ADR 0137). */
export type RelationshipProposer = typeof Manual.Type | typeof Agent.Type;
const RecordFields = {
  version: Schema.Literal(1),
  proposalId: Identifier,
  revision: Schema.Literal(1),
  relationshipId: RelationshipId,
  context: RelationshipContextSchema,
  contextFingerprint: ContextFingerprint,
  content: RelationshipDecisionContentSchema,
  requestedBy: ActorId,
  proposer: Schema.Union([
    Manual,
    Agent,
    Schema.Struct({ kind: Schema.Literal('opy'), runId: Identifier }),
  ]),
};
const DecisionRecord = Schema.Union([
  Schema.Struct({ ...RecordFields, status: Schema.Literal('proposed') }),
  Schema.Struct({ ...RecordFields, status: Schema.Literal('accepted'), acceptedBy: ActorId }),
  Schema.Struct({ ...RecordFields, status: Schema.Literal('withdrawn'), withdrawnBy: ActorId }),
]);
export type RelationshipDecision = typeof DecisionRecord.Type;
/** A name can be shared by multiple grants. Both recorded identities must match. */
export const isAgentProposalBy = (
  record: RelationshipDecision,
  actorId: string,
  grantId: string,
) => {
  const { proposer } = record;
  const sameGrant = proposer.kind === Agent.fields.kind.literal && proposer.grantId === grantId;
  return sameGrant && record.requestedBy === actorId;
};
export interface RelationshipReview {
  readonly context: BoundContext;
  readonly contextFingerprint: string;
  readonly record: RelationshipDecision | null;
}
const withinRecordBudget = (records: readonly RelationshipDecision[]) =>
  records.length <= recordCountLimit &&
  // Withdrawals and acceptances retain their original proposer for the diagram's lifetime.
  records.filter((record) => record.proposer.kind === Agent.fields.kind.literal).length <=
    agentRecordLimit;
const fits = (records: readonly RelationshipDecision[], byteLimit: number) =>
  withinRecordBudget(records) &&
  bytes(JSON.stringify(records)) <= byteLimit &&
  records.every((record) => bytes(JSON.stringify(record)) <= decisionRecordLimit);
export const RelationshipDecisionsSchema = Schema.Array(DecisionRecord).pipe(
  Schema.check(Schema.makeFilter((records) => fits(records, arrayByteLimit))),
);
export const RelationshipDecisionOutcomeSchema = Schema.Union([
  Schema.Struct({ status: Schema.Literal('recorded'), record: DecisionRecord }),
  Schema.Struct({
    status: Schema.Literal('rejected'),
    code: Schema.Literals([
      'ContextChanged',
      'RelationshipMissing',
      'ProposalNotOpen',
      'RevisionMismatch',
      'OperationIdMismatch',
      'DecisionCapacity',
      'ProposalIdUsed',
      'RelationshipAlreadyAssigned',
    ]),
  }),
]);
export type RelationshipDecisionOutcome = typeof RelationshipDecisionOutcomeSchema.Type;
const rejected = (code: Extract<RelationshipDecisionOutcome, { status: 'rejected' }>['code']) =>
  ({ status: 'rejected', code }) as const;
const recorded = (record: RelationshipDecision): RelationshipDecisionOutcome => ({
  status: 'recorded',
  record,
});

export function relationshipContext(
  graph: ZlozGraph,
  relationshipId: string,
  recoveryVersion: number,
): Option.Option<BoundContext> {
  const edge = graph.edges.find(({ id }) => id === relationshipId);
  if (!edge) return Option.none();
  const endpoint = (value: typeof edge.source) => {
    const node = graph.nodes.find(({ id }) => value.node === id);
    return (
      node && {
        nodeId: node.id,
        portId: value.port,
        label: node.label,
        architecture: node.architecture ?? null,
      }
    );
  };
  const source = endpoint(edge.source);
  const target = endpoint(edge.target);
  if (!source || !target) return Option.none();
  return Option.some({
    recoveryVersion,
    relationship: {
      id: edge.id,
      label: edge.label ?? null,
      architecture: edge.architecture ?? null,
    },
    source,
    target,
  });
}
export const contextFingerprint = (context: BoundContext) =>
  sha256Text(canonicalOperationValue(context));

export async function decideRelationship(
  graph: ZlozGraph,
  recoveryVersion: number,
  records: readonly RelationshipDecision[],
  actorId: string,
  command: RelationshipDecisionRequest['command'],
  proposer: RelationshipProposer = { kind: 'manual' },
): Promise<RelationshipDecisionOutcome> {
  if (command.type === 'ShareProposal') {
    if (records.some((record) => record.proposalId === command.proposalId))
      return rejected('ProposalIdUsed');
    if (
      records.some(
        (record) =>
          record.relationshipId === command.relationshipId && record.status !== 'withdrawn',
      )
    )
      return rejected('RelationshipAlreadyAssigned');
    const found = relationshipContext(graph, command.relationshipId, recoveryVersion);
    if (Option.isNone(found)) return rejected('RelationshipMissing');
    const context = found.value;
    if (!Schema.is(RelationshipContextSchema)(context)) return rejected('DecisionCapacity');
    if ((await contextFingerprint(context)) !== command.contextFingerprint)
      return rejected('ContextChanged');
    const record: RelationshipDecision = {
      version: 1,
      revision: 1,
      proposalId: command.proposalId,
      relationshipId: command.relationshipId,
      status: 'proposed',
      content: command.draft.content,
      context,
      contextFingerprint: command.contextFingerprint,
      requestedBy: actorId,
      proposer,
    };
    // Reserve the worst JSON expansion for a valid actor ID for every pending proposal.
    const reserved = [...records, record].map((item) =>
      item.status === 'proposed'
        ? { ...item, status: 'withdrawn' as const, withdrawnBy: '\u0000'.repeat(256) }
        : item,
    );
    return fits(reserved, shareByteLimit[proposer.kind])
      ? recorded(record)
      : rejected('DecisionCapacity');
  }
  const proposal = records.find((record) => record.proposalId === command.proposalId);
  if (proposal?.status !== 'proposed') return rejected('ProposalNotOpen');
  if (proposal.revision !== command.revision) return rejected('RevisionMismatch');
  if (command.type === 'WithdrawProposal')
    return recorded({ ...proposal, status: 'withdrawn', withdrawnBy: actorId });
  const context = relationshipContext(graph, proposal.relationshipId, recoveryVersion);
  if (Option.isNone(context)) return rejected('RelationshipMissing');
  if ((await contextFingerprint(context.value)) !== proposal.contextFingerprint)
    return rejected('ContextChanged');
  return recorded({ ...proposal, status: 'accepted', acceptedBy: actorId });
}

export function installRelationshipDecision(
  records: readonly RelationshipDecision[],
  record: RelationshipDecision,
): readonly RelationshipDecision[] {
  return record.status === 'proposed'
    ? [...records, record]
    : records.map((previous) => (previous.proposalId === record.proposalId ? record : previous));
}
