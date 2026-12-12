# Let agents propose relationship decisions through the OPY aggregate

## Status

Accepted 2026-12-05. The owner chose relationship decisions only, a lifetime budget of 8
agent records per diagram, and that any person who may edit may withdraw an agent's open
proposal. Follows [ADR 0136](0136-admit-agents-to-zloz-rooms-through-a-scoped-mcp-endpoint.md)
and the [agent board assessment](../assessments/2026-12-03-zloz-atproto-agent-board.md), step 2.

## Context

ADR 0136 admits agents to a team's rooms with owner-issued grants. An agent can list and read
diagrams and announce presence, and the Worker's access check refuses every agent edit, so
the aggregate refuses agent commands even if a route exposed one. In the local dogfood with a
real Claude client, the agent read the map, announced its focus and then reported that it
had findings it could not put into the room.

The aggregate already owns a human proposal workflow:
[OPY relationship decision v1](../assessments/2026-11-18-zloz-opy-relationship-decision-v1.md),
implemented in `packages/foldkit-zloz-alchemy/src/relationship-decision.ts`.

- `ShareProposal` binds a statement, rationale, up to three evidence excerpts and an open
  question to one relationship and to a SHA-256 fingerprint of that relationship's context.
  The context is the relationship, its two endpoints and the decisions' recovery version.
- `AcceptProposal` re-checks the fingerprint. `WithdrawProposal` is open to the requester,
  or to an owner for anyone's proposal.
- Share and accept never change the graph or Undo.
- A diagram holds at most 32 records of any status, never pruned, at most one non-withdrawn
  record per relationship, 8 KiB per record and 32 KiB in all.
- Every record has `requestedBy` and a closed `proposer` union, `manual` or `opy` with a run
  id. The contract defers a model-assisted draft until the server can bind its requester,
  scope and provenance.
- `ZLOZ_DECISION_AUTHORING` gates the workflow.
  [ADR 0121](0121-review-shared-proposals-with-clef-in-staging.md) adds an advisory Clef
  review of shared proposals and leaves acceptance with people.

Every `SaveRelationshipDecision` command first calls the host's
`authorize(actor, target, true)`, the same check as a graph operation, so a person who may
propose may also edit. The `DiagramHost` contract already has one optional, narrower hook,
`authorizeRecovery`, which the Teams host restricts to owners.

Graph changes have their own reviewed format:
ADRs [0060](0060-preview-bounded-modelling-patches-before-apply.md),
[0061](0061-decode-versioned-modelling-patch-text-strictly.md) and
[0062](0062-complete-reviewed-patch-cli-and-atomic-apply.md)
define `foldkit-zloz-patch` v1, with an agent provenance, a dry run and atomic apply as one
Undo. The Teams aggregate stores no pending patch.

## Decision

Agents propose and never decide. An agent's proposal is a record in the aggregate,
attributed to the agent by the server, which only a person can accept. This ADR covers
relationship decisions only. Graph-change proposals need their own decision (see
[Out of scope](#out-of-scope)).

1. **A narrower host hook, not a new access level.** `DiagramHost` gains an optional
   `authorizeProposal(actor, target)`. It returns the proposer to record, or
   `DiagramAccessDenied`. When a host does not provide it, the aggregate calls
   `authorize(actor, target, true)` and records `{ kind: 'manual' }`. People's behaviour and
   every existing host stay unchanged. `ShareProposal` and `WithdrawProposal` use the hook;
   `AcceptProposal` keeps `authorize(…, true)`, which refuses every agent.
2. **Provenance comes from the credential, never the request.** The proposer union gains
   `{ kind: 'agent', grantId, name }`. The grant name is copied when the proposal is shared,
   so the record still reads correctly after the grant is revoked or expires. The Teams
   host's hook returns this variant for an agent actor whose grant is active, belongs to the
   team, carries the new capability, and whose creating owner is still an owner or editor.
   For a person it returns `manual` after the existing edit check. The command's wire format
   does not change: an agent sends a manual draft and cannot choose its own proposer kind.
   This is the server-bound provenance the OPY contract asked for before any model-assisted
   draft.
3. **A new grant capability.** `AgentCapability` gains `propose`. Capabilities are already JSON
   text, so no migration is needed. Existing grants keep read and presence. On the owner page,
   the creating owner ticks "May propose relationship decisions"; the box is off by default.
4. **Three MCP tools.**
   - `read_relationship(diagramId, relationshipId)` returns the current edge and endpoints,
     the server's fingerprint and the grant's own current record, if any. The fingerprint
     incorporates the recovery version. The response omits that counter, other authors'
     decisions, past graph context and actor identities. Read the aggregate directly so a
     retry can see the latest committed decision even when the editor feed is catching up.
   - `propose_relationship_decision` takes the diagram, the relationship, the reviewed
     fingerprint and the OPY content (statement, rationale, up to three evidence excerpts
     and an open question). It shares a proposal with a server-generated id. A retry after a
     lost response gets `RelationshipAlreadyAssigned`; `read_relationship` then shows the
     agent's own record.
   - `withdraw_relationship_decision(diagramId, proposalId)` withdraws one of the agent's own
     proposals.

   Inputs are decoded with Effect Schema, refusing unknown properties, within ADR 0136's
   64 KiB body limit and 60-calls-a-minute grant limit.

5. **Agents leave at least 24 of the 32 record slots for people.** A diagram holds at most 8
   agent-proposed records of any status. Records are never pruned, so this is a lifetime
   budget for the diagram, and withdrawn records count, or an agent could exhaust the
   32-record capacity by sharing and withdrawing. The ninth agent proposal is refused with
   `DecisionCapacity`. This matches agents' 8 of 32 presence places. The shared 32 KiB byte
   limit can bind first. Five large agent records could otherwise block even a small human
   proposal. When admitting an agent share, reserve a further 8,193 bytes for one maximum
   human record and its array separator, after reserving terminal attribution on open
   records. This admission check leaves existing readers and human submissions unchanged.
6. **A person rejects by withdrawing.** Any person who may edit the diagram may withdraw an
   agent's open proposal, and the record keeps who withdrew it. Without this, an agent's open
   proposal would block editors from proposing on that relationship until an owner stepped
   in. Proposals from people keep their current rule. An agent may withdraw only its own
   proposals and may never accept.
7. **Visible as an agent's work.** The editor's OPY panel labels the record "Proposed by agent
   ‹name›" next to the existing "Human draft" and "Proposed by OPY" labels, and renders the
   content as text, as it does today. Evidence excerpts are the agent's own claims; the panel
   does not present them as verified. Where Clef shadow review is on, it reviews agent
   proposals like any other, and its result stays advisory.
8. **Reader before writer.** Open tabs decode records with the closed proposer union, so a
   tab loaded before this change would fail to decode a frame containing an agent record.
   The reader (the schema variant and the label) ships with `ZLOZ_AGENT_PROPOSALS` off.
   Staging turns it on in a later deploy, after the reader has been live there.
9. **Off by default, three switches.** Agent proposing needs `ZLOZ_DECISION_AUTHORING`,
   `ZLOZ_AGENT_ACCESS` and the new `ZLOZ_AGENT_PROPOSALS`, all of which default to false, and a
   grant with `propose`. Production enablement is a separate decision.

## Options considered

| Option                                                        | Why not                                                                                                                                                                                                                                             |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Give agents `edit` and rely on Undo                           | Changes the shared graph without a person's acceptance. Undo is per actor, so people would clean up after agents. Fails the assessment's rule that agents propose and people decide.                                                                |
| A separate proposal store (D1 table or agent inbox)           | Duplicates the aggregate's proposal identity, fingerprint binding and acceptance, and creates a second acceptance path that bypasses the live room.                                                                                                 |
| Replace `authorize`'s `edit: boolean` with three levels       | Touches every call site and every host, including the test fixture hosts, to serve one command. The optional hook follows `authorizeRecovery` and leaves existing hosts unchanged.                                                                  |
| Infer "agent" from the `agent_` prefix of `requestedBy`       | The core would depend on a Teams naming convention it does not own, and tabs without the new label would show an agent's proposal as a "Human draft". A provenance mistake is worse than a reader-first rollout.                                    |
| Graph-change proposals first, as pending `foldkit-zloz-patch` | Needs new pending storage in the aggregate, a rule for stale bases against live operations, and a review surface in the room. Relationship decisions already have all three, so they measure whether agent proposals are worth people's time first. |

## Consequences

- An agent's findings can enter the room as reviewable, attributed records without any agent
  write to the graph.
- `foldkit-zloz-alchemy`'s record schema and `DiagramHost` grow, additively. The package is
  private and the Teams Worker and test fixtures are its only hosts.
- A diagram's agents share a budget of 8 proposals, ever. If dogfooding exhausts it, the
  next decision is record retention, not a bigger cap.
- Editors gain the right to withdraw an agent's proposal, which they do not have for another
  person's.
- People spend attention reviewing agent proposals. That cost is the measure for continuing.

## Decision challenge

**Trigger.** New writable agent execution: an external agent's input becomes durable,
shared state in the aggregate, under a new grant capability and a changed record schema.

**Existing platform ownership.** The OPY aggregate already owns proposal identity, context
binding, capacity, acceptance and the live delivery of records to every tab. ADR 0136 owns the
agent credential and actor. Clef owns advisory review. This decision adds a capability, a
host hook and three tools, and no new store.

**Strongest counterargument.** Agent proposals spend the scarcest resource on a board:
people's attention. An agent can write plausible proposals faster than people can review them,
and its content can carry prompt-injected text aimed at the next agent that reads the record.
The counter: each diagram allows at most 8 agent records, ever; every record is bounded,
labelled as an agent's and rendered as text. Acceptance needs a person and a fresh
fingerprint. Accepting changes no graph and no Undo. The slice exists to measure whether
people accept agent proposals, and the measure is how many they accept against how many they
withdraw.

| Claim                                        | Current evidence                                                            | Gap                                           | Required evidence                                                                                                                                         |
| -------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agents cannot accept or change the graph     | Accept keeps `authorize(…, true)`; the access check refuses all agent edits | New hook could be wired to the wrong commands | Aggregate test: an agent's accept, a withdrawal of a person's proposal, an operation and a restore all fail                                               |
| Provenance cannot be forged                  | Proposer is set by the server today (`manual`)                              | Agent variant not built                       | Test: a request naming any proposer still records the hook's result; a person never gets `agent`                                                          |
| People's behaviour is unchanged              | Default hook is the current check                                           | None beyond the change                        | Existing relationship-decision and runtime tests pass unchanged                                                                                           |
| Old tabs do not break                        | Frame decode uses the closed union                                          | Reader-first order not yet exercised          | Editor test decodes a frame with an agent record; staging enables the flag only in a deploy after the reader                                              |
| Agents cannot crowd out people's proposals   | 32-record capacity and one record per relationship exist                    | No agent cap                                  | Test: the ninth agent record is refused and a person can still share; an editor withdraws an agent's proposal on a relationship and then shares their own |
| Revocation and demotion take effect at once  | ADR 0136 checks the grant on every request                                  | New capability not checked                    | Test: no `propose`, revoked, expired and demoted-creator grants are refused; the flag off refuses                                                         |
| Agent proposals are worth people's attention | One dogfood agent reported findings it could not record                     | No proposals yet                              | Staging dogfood: record each agent proposal's outcome, accepted or withdrawn, for the review below                                                        |

**Minimum credible slice.** The proposer variant and its editor label; `authorizeProposal`
with the Teams host's implementation; the `propose` capability and the owner page tick box;
the three tools; the agent cap and the editors' withdraw rule; all behind the three flags and
verified on the local Alchemy stack.

**Stop conditions.** Stop and revisit:

- if the hook cannot keep accept, operations and restore refused to agents without changing
  `authorize`;
- if `read_relationship` would reveal anything the grant could not already read through
  `read_diagram`;
- if the client cannot decode the new variant without a reload;
- if, in staging dogfood, people withdraw most agent proposals, or the 8-record budget runs out
  before anyone has accepted one.

**Verdict.** proceed, after the owner's decision on 2026-12-05:

1. **Scope.** Relationship decisions only. Graph-change proposals need their own ADR.
2. **Budget.** At most 8 agent records per diagram, of any status, for the diagram's lifetime.
   If dogfooding uses it up, the next decision is record retention, not a bigger cap.
3. **Rejection.** Any person who may edit may withdraw an agent's open proposal. Proposals
   from people keep the current rule: the requester or an owner.

## Out of scope

- Graph-change proposals: pending `foldkit-zloz-patch` records in the aggregate, their review
  and atomic apply.
- Agents accepting anything, agent edits, claims and leases, board questions and handoffs.
- Record retention or pruning.
- OPY-issued (`opy`) drafts.
- atproto identities.
- Production enablement.

## Verification

- `packages/foldkit-zloz-alchemy`: tests that cover the following.
  - The decision records the hook's proposer.
  - The default hook keeps `manual` and the edit check.
  - An agent's share and own withdrawal succeed.
  - An agent's accept, its withdrawal of a person's proposal, its operations and its restore
    fail.
  - The ninth agent record is refused while a person can still share.
  - An editor can withdraw an agent's proposal but not another person's.
- `apps/zloz-server/test/agents.test.ts`, on local D1 with the real Better Auth: tests that
  cover the following.
  - `propose` is granted only when the owner asks for it.
  - Each of the three flags refuses when off.
  - Revoked, expired, demoted-creator and wrong-team grants are refused.
  - The tools refuse unknown fields and stale fingerprints.
  - `read_relationship` returns only the relationship and its endpoints.
- `apps/zloz-team` editor tests: a frame with an agent record decodes, and the panel shows
  "Proposed by agent ‹name›".
- `apps/zloz-team/test/runtime.test.ts`, on the local Alchemy stack with Astro and Chromium:
  - An MCP client proposes through the Teams origin.
  - A person sees the labelled proposal in the OPY panel and accepts it.
  - The graph and Undo are unchanged.
  - Revoking the grant ends the agent's next call.
- `bun run check` and the workspace typechecks.
- Review on 2027-01-15, or after the first 20 agent proposals on staging, whichever comes
  first: the accepted and withdrawn counts decide whether graph-change proposals come next.
