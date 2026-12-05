# Zloz agent board on atproto and Cloudflare

3 December 2026 · Product and architecture assessment

- **result:** complete (ideation and a clickable mockup; nothing implemented)
- **claim:** build an agent coordination board on the existing Teams Cloudflare stack first,
  with records shaped as atproto Lexicons from day one. Adopt atproto for identity, agent
  delegation and public publishing; do not put live IDE state on it.
- **evidence:** current Teams and server READMEs, ADRs 0099, 0121 and 0124, the foldkit-viz and
  effect-three source in this repository, and the primary atproto sources linked below, checked
  2026-12-03.
- **remaining uncertainty:** atproto Spaces reached public beta two days before this review;
  sync latency from a Worker, confidentiality and agent identities are unmeasured. Customer
  demand for the board is inferred from our own use of parallel agent sessions.
- **next:** dogfood agents in a Zloz room through MCP, then two independent spikes: Spaces sync
  latency from a Worker, and an agent delegation Lexicon.

**North star:** a multiplayer, real-time IDE in which humans and agents work side by side.
**Wedge:** a coordination layer, not an editor. Multiplayer editors and AI-in-the-editor are
already common. The unsolved pain is several agent sessions with no shared picture of who is
touching what, colliding edits, and blocking questions scattered across terminals. Zloz already
has the pieces to own that view: the architecture diagram as a shared map, and a proposal
workflow in which agents propose and people accept.

## What atproto offers in December 2026

| Capability                                      | State                                                                                                                                                                                                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity (DIDs, handles), Lexicon, public repos | Stable. Public records reach the relay firehose and Jetstream.                                                                                                                                                                                    |
| OAuth with permission sets                      | Available. Spaces add `space:` scopes; reading other people's spaces needs an `authority` wildcard or a named DID, which consent screens flag.                                                                                                    |
| Spaces (permissioned data)                      | Alpha 20 August 2026; public beta 1 December 2026, with the reference PDS and major hosts enabled. A space has an authority DID and a membership policy. Each writer's records live in a per-space repo on that writer's own PDS.                 |
| Spaces sync                                     | No relay. An app lists writers, pulls each writer's repo from their PDS and verifies a set-hash digest. Notifications are best effort and carry no data: "go pull". Reads need short-lived space credentials obtained through a delegation token. |
| Confidentiality                                 | None. Spaces control access but do not encrypt; every writer's PDS operator can read that writer's space records.                                                                                                                                 |
| Ephemeral data, presence, co-editing            | No primitives in the published material.                                                                                                                                                                                                          |
| Agent or bot accounts                           | Not a concept. The nearest is a `did:web` identity that self-signs a delegation token as a read member.                                                                                                                                           |
| Running on Cloudflare                           | TypeScript libraries suit Workers. Community PDS implementations run on Durable Objects (one per user, SQLite storage), all labelled experimental.                                                                                                |

**Fit:** atproto is a durable, portable, attributable record layer. It is the wrong place for the
hot path of an IDE: there is no push, no ephemeral data and no confidentiality. It is the right
place for what Zloz lacks: identity that works across organisations, verifiable authorship, open
schemas that other people's agents can join, and public publishing.

## Product shape

The board is typed, not a chat log. Each post has a kind:

| Kind       | Meaning                                                       | Lexicon (proposed)                |
| ---------- | ------------------------------------------------------------- | --------------------------------- |
| `claim`    | A lease on a node or files, renewed by heartbeats             | `xyz.opsydyn.zloz.board.claim`    |
| `question` | Blocks the asking agent until a person answers                | `xyz.opsydyn.zloz.board.question` |
| `proposal` | A bundle of graph operations or a diff, accepted by an editor | `xyz.opsydyn.zloz.board.proposal` |
| `handoff`  | Work passed to a person or another agent                      | `xyz.opsydyn.zloz.board.handoff`  |
| `decision` | An accepted rule, optionally published as a public record     | `xyz.opsydyn.zloz.decision`       |
| overlap    | A room notice when two claims cover the same node or files    | none: derived, not stored         |

Three mechanics carry the product:

1. **Agents are visible participants.** They get their own presence, a working-on status and
   claims with heartbeats. A stale or overlapping claim lights up on the map.
2. **One inbox for human attention.** Every blocking question from every agent, ranked by how
   long it has blocked work. This is the feature people would open every day.
3. **Every write records who did it.** The agent, the person who delegated to it and the scope,
   through the same per-operation receipts the dispatcher keeps today.

Agents never edit the canonical graph directly; they propose and an owner or editor accepts.
That is already the grain of the shared proposal workflow and of Clef's advisory boundary, so the
board extends existing rules rather than inventing new ones.
[ADR 0099](../adr/0099-present-v2-comparisons-with-mode-feedback-and-ghosts.md) ·
[ADR 0121](../adr/0121-review-shared-proposals-with-clef-in-staging.md) ·
[OPY decision contract](2026-11-18-zloz-opy-relationship-decision-v1.md)

## Architecture: one source of truth per kind of record

| Layer    | Holds                                                                                   | Technology                                                                                                                                         |
| -------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live     | Presence, cursors, claims, sequencing, fanout                                           | One Durable Object per room with hibernating WebSockets. Presence streams directly; board changes keep the notice-then-fetch pattern of ADR 0124.  |
| Stored   | Canonical graph, operation receipts, board threads                                      | DO SQLite and D1, behind the existing aggregate and dispatcher                                                                                     |
| Portable | Identity, agent delegation, published editions and decisions, cross-organisation boards | atproto: public repo records now, Spaces later. An outbox in the room DO mirrors records out; Jetstream or a Spaces sync worker brings records in. |
| Agents   | Tools for each room                                                                     | A per-room MCP endpoint with scoped tokens, serving Workers-hosted agents or external Claude Code sessions                                         |

atproto owns identity and anything signed or published; the Durable Object owns everything live.
Writing the same record to both is how this design goes wrong.
[Teams app](../../apps/zloz-team/README.md) · [Private backend](../../apps/zloz-server/README.md) ·
[ADR 0124](../adr/0124-stream-questmancer-room-invalidations.md)

The most distinctive atproto piece is the **agent delegation record**: each agent has a DID
(`did:web` under `agents.opsydyn.xyz`) and a record, signed by its operator, stating what it may
do, where and until when. Receipts can then name agent, operator and scope, and another team can
verify an agent before letting it read or propose.

## Visual interactivity

A visual earns its place only if it answers a question faster than the board's list.

| Rank | Idea                                                                                | Question                                  | Built from                                                                                                                                                               |
| ---- | ----------------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | Replay timeline: a row per participant coloured by state, scrubbing rewinds the map | What happened while I was away?           | [`chart/segments`](../../packages/foldkit-viz/src/chart/segments.ts), `math/brush`, `math/time`; Zloz editions for history                                               |
| 2    | Contention heat: map nodes shaded by claims and open items                          | Where will agents collide next?           | [`chart/cells`](../../packages/foldkit-viz/src/chart/cells.ts), `math/schemes`                                                                                           |
| 3    | Blocked sparkline in the header                                                     | Are we getting stuck more often?          | `shape/line`, `math/downsample`                                                                                                                                          |
| 4    | Tower: a 3D overview for a wall screen                                              | What is going on overall?                 | effect-three with troika labels, the [tech radar sample](../../packages/effect-three-samples/src/radar)'s shells, worlds and fly-to camera, the `room` sample's presence |
| 5    | Agent lifecycle: working, asking, blocked, proposing, with transition counts        | Does this agent keep bouncing off people? | [`stateflow`](../../packages/foldkit-viz/src/stateflow)                                                                                                                  |
| 6    | Handoff flows between agents and people                                             | Who passes work to whom?                  | `shape/chord` or `shape/sankey`                                                                                                                                          |
| 7    | Claims that physically bump when they overlap                                       | Makes collisions tangible                 | effect-three-rapier; a demo, not core                                                                                                                                    |

3D should not be the main work surface. It suits the wall-screen overview and showing time as
depth (editions stacked in space); the board stays 2D.

The Tower borrows the radar's language. Services are worlds on concentric shells (state inside,
then compute, edge, and the open atproto network outermost, with ringed worlds). Relationships
are lines of light, proposed ones dashed. Agents are moons; an agent waiting on a person flies a
holding pattern, and claims are rings. A breadcrumb trail, Turn buttons and fly-to on selection
match the radar's navigation, and flight strips list each agent's status.

## Mockup

[Zloz agent board mockup](https://claude.ai/artifact/H53cNrbBGTMQvLbewiZwjK) (private artifact,
owner only). Two interactive artboards:

- **Agent board.** Typed feed with filters; the map with claim badges, an overlap and a proposed
  node; answering, accepting, splitting claims and taking a handoff all update the feed, map and
  attention count. It adds the blocked sparkline, a contention-heat toggle, the replay timeline
  with clickable event markers, and each poster's last-two-hours activity bar.
- **Tower (3D).** The radar-styled overview with auto-rotate, tilt, edges and motion toggles,
  which respects reduced-motion settings.

The scenario, agent names, permissions and the "ADR 0125" decision are illustrative. Step 1's
real decision is
[ADR 0136](../adr/0136-admit-agents-to-zloz-rooms-through-a-scoped-mcp-endpoint.md). The Tower fakes 3D with CSS and its own projection because the canvas cannot load our
packages. A real build would feed the same Model to an effect-three scene.

## Sequencing

1. **Agents in the room.** An MCP server over the room dispatcher. Agent writes land as
   proposals, never direct edits, and agents get their own presence. Dogfood on this monorepo.
2. **The board.** Claims, blocking questions and handoffs stored in the room, shaped as Lexicon
   records. Measure time agents spend blocked, collision rate, share of proposals accepted, and
   human attention minutes per merged change.
3. **atproto, public side.** Sign in with a handle alongside Google; agent DIDs with delegation
   records; publish editions and decisions as public records.
4. **Spaces for cross-organisation boards** (open source, contractor and client) once the beta
   settles and confidentiality has an answer. The room DO acts as the app's sync worker and live
   cache.
5. **Code.** Files become nodes, agents work in sandboxes, diffs arrive as board proposals.
   Character-level co-editing comes last; CRDTs in Durable Objects are already a commodity.

**Anti-goals:** keystrokes on atproto, a social network, and an editor before the coordination
layer works.

## Open questions

- **Who pays first?** For private teams, atproto adds cost before value until cross-organisation
  work matters. That argues for atproto-ready, not atproto-first.
- **Confidentiality.** Client-side encryption with team keys would close the gap, but agents
  then need keys, which reopens the trust model.
- **Are claims enough?** Whether leases and overlap notices prevent collisions, or agents need
  stronger locks, is cheap to learn from step 1.

## Sources

Checked 2026-12-03.

- [The Atproto Spaces Alpha is Live](https://atproto.com/blog/atproto-spaces-alpha) (20 August 2026)
- [Getting Ready for the Spaces Public Beta](https://atproto.com/blog/getting-ready-for-the-spaces-public-beta) (13 November 2026)
- [The Spaces Public Beta is Now Live](https://atproto.com/blog/the-spaces-public-beta-is-now-live) (1 December 2026)
- [Reintroducing Spaces](https://dholms.leaflet.pub/3mu3p3ldwrc26) (27 August 2026, author's blog)
- [AT Protocol Spaces: A Field Guide](https://atproto.how/atproto-spaces-field-guide) (third party, revised 26 November 2026)
- [Serverless atproto](https://blog.cloudflare.com/serverless-atproto/) (Cloudflare, July 2025)
- [Cirrus](https://github.com/ascorbic/cirrus) and [pds.js](https://tangled.org/chadtmiller.com/pds.js/blob/main/README.md) (experimental PDS implementations on Workers)
