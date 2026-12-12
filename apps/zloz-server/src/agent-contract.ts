import { Effect, Schema } from 'effect';

/** ADRs 0136–0137. New and existing grants keep the original scope unless an owner opts in. */
export const AgentCapability = Schema.Literals(['read', 'presence', 'propose']);
export type AgentCapability = typeof AgentCapability.Type;
export const agentCapabilities: ReadonlyArray<AgentCapability> = ['read', 'presence'];

/** Lower-case, digits and dashes: it appears in presence and receipts. */
export const AgentName = Schema.String.pipe(
  Schema.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{0,39}$/)),
);
export const agentGrantDays = [1, 3, 7] as const;
export const AgentGrantDays = Schema.Literals(agentGrantDays);

export const CreateAgentGrant = Schema.Struct({
  name: AgentName,
  days: AgentGrantDays,
  propose: Schema.optionalKey(Schema.Boolean),
});
export const RevokeAgentGrant = Schema.Struct({
  grantId: Schema.String.pipe(Schema.check(Schema.isPattern(/^[A-Za-z0-9_-]{1,64}$/))),
});

export const AgentGrantView = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  capabilities: Schema.Array(AgentCapability),
  createdBy: Schema.String,
  createdAt: Schema.Number,
  expiresAt: Schema.Number,
  revokedAt: Schema.NullOr(Schema.Number),
  lastUsedAt: Schema.NullOr(Schema.Number),
});
export type AgentGrantView = typeof AgentGrantView.Type;
export const AgentGrantList = Schema.Struct({
  grants: Schema.Array(AgentGrantView),
  endpoint: Schema.String,
  proposalsEnabled: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
});
/** The token appears here once and is never readable again. */
export const CreatedAgentGrant = Schema.Struct({ grant: AgentGrantView, token: Schema.String });
