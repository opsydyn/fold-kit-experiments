# Questmancer on Teams staging

Questmancer opens from the signed-in workspace home. For this pilot, one Teams
owner can host one Moonwell Observatory table per enabled team. They assign
Mira, Brasswick and Wicket to three different existing teammates. Those
teammates get a **Join party** link on the workspace home and **Resume session**
after joining. A new teammate can first join through the existing Teams
invitation flow.

The DM can use the existing Google session and invite QA players by their full
Gmail plus aliases. Each player opens their own invitation and chooses
**Continue with email**, then enters the code and accepts the invite in a
separate browser profile. Follow the
[Teams email sign-in runbook](staging-runbook.md#invited-email-sign-in) to
enable and qualify delivery before the playtest.

## Local qualification

Run from the repository root after building the Teams workspace dependencies.

```sh
bun run --filter @opsydyn/zloz-team typecheck
bun test apps/zloz-team/test/questmancer.test.ts
```

The test creates an isolated local Alchemy stage. It uses D1-backed fixture
sessions, real Teams provisioning, distinct Chrome contexts, and a local
email outbox to exercise invited sign-in for two QA aliases. It opens the
dashboard, creates the table, joins three players,
moves their assigned tokens, previews sample art, reveals the room, applies
Pip's sprite and publishes the recap. It also checks that outsiders, removed
members and other player seats cannot read or write beyond their permissions.
The room WebSocket test checks that all four browsers stop reading room and
Ledger state while idle. It cuts Wicket’s socket before a reveal and verifies
catch-up on reconnect. It also suppresses Mira’s reveal notice while her socket
stays open and verifies catch-up when her tab regains focus, with the same
document still loaded. The test inspects player frames for private draft and
Ledger activity.
See the [Moonwell WebSocket playtest](evidence/questmancer-websockets/README.md)
for the localhost results and screenshots.
Use `ZLOZ_QUESTMANCER_EVIDENCE` with a local directory to save dashboard and
published Ledger captures. The fixture app and browser test submit no provider
inference.

## Local Effect UI inspector

From the repository root, run:

```sh
bun run dev:questmancer-inspector
```

The command starts the local Teams fixture and opens four signed-in Chromium
windows for a DM and three sample players. In the DM window, prepare and
reveal a room. In a player window, choose **Pick** in the Effect UI inspector
and click the room heading. Close the DM window or press Ctrl+C to end the
fixture.

Use `bun run test:questmancer-inspector` for the automated version. It picks
Brasswick’s room heading and verifies the owning `QuestmancerTable` instance,
the `ObservedRoom` update, the `connection.room.backdrop.title` diff, and
the title command. Wicket keeps the last known room visible while offline.
After reconnect, the inspector shows `connection._tag` changing from
`Reconnecting` to `Live` as the room catches up in the same document.
Set `ZLOZ_QUESTMANCER_EVIDENCE` to save screenshots of both field diffs.

Each launch copies the tracked working files into a temporary directory and
installs matching Effect UI, UI Kit and DevTools snapshots there. Rerun the
command to pick up edits from the worktree. The launcher removes the temporary
copy at exit. Normal builds use the published runtime pins. The overlay
runs on the loopback development table with WebMCP disabled.

## Signed-in staging acceptance · 28 November 2026

The DM, Mira, Brasswick, and Wicket exercised a fresh reveal, reconnect, and
Ledger draft and publish. The follow-up on `3a06a55b` verified that Mira’s
already-open Firefox tab caught up to the current room and published recap
without a reload. The [signed-in staging record](evidence/questmancer-websockets/README.md#signed-in-teams-staging--28-november-2026)
links the corresponding deployments. The [local inspector screenshots](evidence/questmancer-websockets/README.md#local-inspector--28-november-2026)
show the reveal and reconnect field changes.

## Reviewed staging plan

Follow the existing [Teams staging runbook](staging-runbook.md) for the
configured account, stage, origin and credentials. Leave
`ZLOZ_QUESTMANCER_TEAM` unset or empty to keep the feature closed. Set it to the
ID of the single staging test team when qualifying the invite-only experience.

The first deployment needs a reviewed full Alchemy plan. Review the new private
Worker, its service binding from Astro, the SQLite room namespace, the sample
art Workflow and the private R2 bucket. The Worker has no custom domain or
Workers.dev or preview URL. Existing Teams resources should continue to target
the same database and bindings. The quick code-only deploy guard should reject
the resource changes for this first plan.

After authorized activation, use the four approved signed-in identities in
separate browsers and repeat the local walkthrough. Confirm that a player gets
no job payload or draft through either the preview or asset route, and that the
same links fail after team membership is removed. Record the plan, deployed
Worker versions and actual browser outcomes. Disable the pilot by clearing its
team ID in the reviewed staging configuration. The room Worker and its data are
retained so the team can resume if the flag is re-enabled.

## Current art path

The Workflow saves the preserved Moonwell backdrop and Pip sprite to the room's
private R2 prefix. This qualifies the hosted asset and review architecture with
deterministic input. The separately verified live FLUX prototype still uses a
Mac-specific image normalizer. Live hosted inference and portable normalization
need their own qualification.

## Local evidence before staging activation

- Result — complete
- Claim — A Teams owner hosted Moonwell from the dashboard, and three invited teammates joined and moved their own tokens. Each player reconnected and decoded the archived backdrop in the published Ledger.
- Evidence — The focused Questmancer test passed in four Chrome contexts. It exercised signed fixture sessions, membership, two Workflow art jobs, R2 retrieval, DM-only notes, publication and access denial after removal. Repository lint, typecheck and the local production-style Teams build passed.
- Remaining uncertainty — Live hosted inference and the Cloudflare account plan remain unqualified. The Teams retry reported 185 passing tests, three skipped, and two failures in Diagram Evolution and shared Undo on this checkout.
- At this checkpoint, the recommendation was to hold activation pending plan review and the diagram regression gate. See the signed-in staging acceptance above for the later hosted outcome.

## Owner preview

Set `ZLOZ_QUESTMANCER_PREVIEW_TEAM` to the ID of the single staging team.
A current owner of that team can open **Preview Moonwell** from the dashboard or
go straight to `/app/<teamId>/questmancer/preview`. The preview uses sample art
and the tabletop renderer. Panning, zooming and fitting the scene operate in
the browser and create no room data. Clear the preview team ID to close it.

The preview has its own team setting. The live pilot remains controlled by
`ZLOZ_QUESTMANCER_TEAM`. A hosted smoke check should confirm that a signed-out
visitor is sent to sign-in with the preview as their return destination.
