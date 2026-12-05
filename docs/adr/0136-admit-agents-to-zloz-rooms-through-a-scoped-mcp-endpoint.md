# Admit agents to Zloz rooms through a scoped MCP endpoint

## Status

Accepted 2026-12-04. The owner chose owner-issued grants (agents act as themselves, never as a
person) and a first slice of reading and presence only, with every agent write refused.
Follows the [agent board assessment](../assessments/2026-12-03-zloz-atproto-agent-board.md),
step 1.

## Context

Teams diagrams are reachable only through a signed Better Auth cookie session. The private
Worker checks Origin on every non-GET request, the current session row and team membership,
and the Domain host repeats that check for each command and live delivery
([private backend](../../apps/zloz-server/README.md)). Presence is a volatile per-diagram
Durable Object that keeps 32 peers for 15 seconds. There is no agent identity, no bearer
credential and no MCP surface.

Coding agents (Claude Code sessions and Workers-hosted agents) need to read the shared map
and show people what they are working on. Giving an agent a human's cookie would hand it the
human's full authority, put a long-lived credential in a sandbox and make its writes
indistinguishable from the human's.

## Decision

1. **Agent grants.** A team owner creates a named grant for the team. The server generates a
   32-byte random token, shows it once and stores only its SHA-256 hash in a new `agentGrant`
   table (forward migration `0007`): id, organization, creating owner, name, capabilities,
   expiry (1, 3 or 7 days), revocation time, last use. Owners list and revoke grants. A team
   holds at most ten live grants, and a grant's identity, token and expiry cannot be rewritten
   (both enforced by D1 triggers).
2. **Agents are their own actors.** A grant resolves to the Domain actor
   `{ userId: "agent_<grantId>", sessionId: "grant_<grantId>" }`, so receipts and presence name
   the agent, and the grant names its operator. The Worker's access check (behind the host's
   `authorize`) recognises the grant prefix, checks the grant is active, matches the team, and
   that its creating owner is still an owner or editor. In this slice it **denies every edit**
   for an agent actor, so the aggregate refuses agent writes even if a route were mistakenly
   exposed. The adapter's public `DiagramHost` contract is unchanged.
3. **One MCP endpoint.** `POST /api/zloz/agents/mcp` on the private Worker, reached through
   the Teams API proxy. It accepts only `Authorization: Bearer`, rejects any request that also
   carries a cookie, and is the single path exempt from the Worker's Origin check: it refuses
   any browser Origin but the site's own itself. It is stateless Streamable HTTP with JSON
   responses (protocol versions 2025-11-25, 2025-06-18 and 2025-03-26; `initialize`, `ping`,
   `tools/list`, `tools/call`; notifications get 202; no batches). Bodies are capped at
   64 KiB and calls are limited to 60 a minute per grant by a Workers rate limit binding.

   The handler is a small hand-written module (`apps/zloz-server/src/agent-mcp.ts`), not the
   `@modelcontextprotocol/sdk` server. The SDK 1.29 `Server` imports Ajv eagerly for output
   schema validation, and Ajv compiles validators with `new Function`, which workerd forbids;
   it also pulls in zod. The four tools need none of that: their inputs are decoded with
   Effect Schema, refusing unknown properties.

4. **First tools**: `list_diagrams`, `read_diagram` (canonical graph and version),
   `read_presence` (who, person or agent, is focused on which nodes) and `announce_presence`
   (the agent's focus nodes and a short status, on the existing presence TTL).
5. **Visible to people.** Presence peers gain `kind: "person" | "agent"` and an optional
   status. Agents may hold at most 8 of the 32 presence places, so they cannot crowd people
   out. The editor's Here now list labels agents with their status, and the canvas badges
   each node an agent says it is looking at. Peers from a server without these fields decode
   as people.
6. **Owner page.** `/app/{team}/agents`, linked from the team page for owners, creates a
   grant and shows its token once in that response (`no-store`, no referrer) with the
   endpoint and a client configuration, then lists and revokes grants.
7. **Off by default.** `ZLOZ_AGENT_ACCESS` defaults to false. Staging enables it only after
   the qualification below.

## Decision challenge

**Trigger.** New external, writable-agent execution, a new credential type and an exception
to the Origin check.

**Existing platform ownership.** Better Auth owns sessions and membership but 1.7.7 ships no
OAuth provider for MCP clients (only `generic-oauth`, `jwt` and proxy plugins). The
Cloudflare Agents SDK and `workers-oauth-provider` could host MCP with OAuth on Durable
Objects. The MCP SDK already in the catalog has a Web-standard stateless transport.

**Strongest counterargument.** Static bearer grants are a second credential system outside
Better Auth, and MCP clients increasingly expect OAuth. A leaked token works until expiry or
revocation. The counter: agents in sandboxes and CI are headless, OAuth would mint tokens that
act as a human rather than as an agent, and a hashed, team-scoped, short-lived, revocable,
read-and-presence-only grant bounds the damage of a leak to reading one team's diagrams for
at most 7 days.

| Claim                                     | Current evidence                                  | Gap                             | Required evidence                                                   |
| ----------------------------------------- | ------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------- |
| Agents cannot write the graph             | Domain host already gates every command on `edit` | Agent actors not yet recognised | Runtime test: an agent actor's operation, decision and restore fail |
| Cookies never authenticate the MCP route  | None                                              | New route                       | Test: cookie-only and cookie-plus-bearer requests are refused       |
| Revocation and expiry take effect at once | Session checks run on every request               | Grant table not built           | Test: revoked, expired and demoted-owner grants are refused         |
| The MCP endpoint runs on workerd          | SDK `Server` needs Ajv code generation            | Hand-written handler instead    | Local stack test of `initialize`, `tools/list`, `tools/call`        |
| Presence shows agents to people           | Presence DO and editor peers exist                | No `kind` field                 | Editor test and browser check of an agent badge                     |
| Agents find this useful                   | Our own parallel agent sessions                   | No usage                        | Dogfood on this monorepo, as the assessment's step 1 sets out       |

**Minimum credible slice.** Grants, the MCP endpoint with the four tools, agent presence in
the editor, and the owner's create/list/revoke controls, all behind the flag and verified on
the local Alchemy stack.

**Stop conditions.** Stop and revisit if MCP cannot be served on workerd within the Worker
size limit (the SDK server could not, so the handler is hand-written); if the Teams proxy cannot pass `Authorization` unchanged; if agent
actors cannot be refused edits without changing the adapter's public `DiagramHost` contract;
or if presence capacity (32 peers) would let agents crowd out people.

**Verdict.** proceed, after the owner's decision on 2026-12-04: owner-issued grants, and read
and presence only.

## Out of scope

Claims with leases and overlap notices, board questions and handoffs, agent proposals of graph
operations or relationship decisions, atproto DIDs and delegation records, OAuth, and any
production enablement. Each needs its own decision.

## Verification

- `apps/zloz-server/test/agents.test.ts`, on local D1 with the real Better Auth: owner-only
  issue, list and revoke; hashed storage; unknown fields refused; the ten-grant cap and
  immutability triggers; expiry, tampering, another team, a person's actor and creator
  demotion all refused; agents refused every edit by the access check; agent presence capped
  at 8 of 32; the MCP endpoint's method, Origin, cookie, bearer, protocol version, body and
  tool checks.
- `apps/zloz-team/test/agent-presence.test.ts` and `editor.test.ts`: peer decoding with and
  without the new fields, agent labels, and focus badges at world positions.
- `apps/zloz-team/test/runtime.test.ts`, "an owner grants an agent…", on the local Alchemy
  stack with Astro: the owner page creates a token once and never lists it again; editors and
  invalid forms are refused; an MCP client initialises, lists and reads a diagram and
  announces presence through the Teams origin; a person's heartbeat sees the agent; Chromium
  shows the Here now label and the node badge; revoking ends the next request with 401.
- No route gives an agent actor a write path, so the aggregate's refusal is shown by the
  access check's own test rather than an end-to-end write attempt.
- `bun run check` and the workspace typechecks.
