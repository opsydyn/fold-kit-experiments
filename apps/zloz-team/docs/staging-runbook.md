# Zloz team staging and recovery

This runbook covers the approved M4 staging candidate at
`https://teams-staging.opsydyn.xyz`. Production and real pilot invitations need
separate authority. Existing `zloz.opsydyn.xyz` stays on its own stack.

For the invite-only Moonwell pilot, see [Questmancer on Teams staging](questmancer-staging.md).

## Quick staging deploy from GitHub

A successful push CI run on the current `main` commit starts **Deploy Teams staging**.
The job serializes releases, rechecks the commit before apply, and builds and verifies
that exact SHA. A manual rerun uses the same CI and migration checks.

The release verifies the existing Teams D1 database and its ordered Alchemy migration
names and hashes. The only approved pending migration is `0007_agent_grants.sql`; every
earlier file must already be in staging's history, unchanged. After apply, the job verifies
database identity, preserved history rows, the `diagramDirectory.nameRevision` column
definition, and the `agentGrant` table's columns, index and triggers. A retry verifies the
completed state. The run summary records migration and hosted smoke results. Other
infrastructure changes require extending the reviewed guard before they can ship
automatically.
Before the [Alchemy beta.88 Domain move](#alchemy-beta88-domain-move-one-time), the quick
deploy stopped with `ZlozTeamServer has binding changes`. Staging's move was applied on
2026-12-05.

The guard (`tools/staging-migration.ts`) names one reviewed migration, with its hash and
the schema it creates. A new migration file stops the quick deploy until the guard is
reviewed for it, and `test/staging-migration.test.ts` fails as soon as the files and the
guard disagree.

The `teams-staging` environment restricts deployment to `main` and supplies the
staging Google client and operator token. The workflow uses the existing
Cloudflare deployment credentials and keeps bootstrap disabled, and OPY and
[agent access](#agent-access) enabled.
Keep these GitHub Actions variables in the `teams-staging` environment in
sync with the approved settings on the serving Workers.

| Variable                        | Staging setting                           |
| ------------------------------- | ----------------------------------------- |
| `ZLOZ_EMAIL_SIGN_IN_TEAM`       | Team allowed to sign in by email          |
| `ZLOZ_EMAIL_SIGN_IN_FROM`       | Approved sender for email sign-in         |
| `ZLOZ_QUESTMANCER_TEAM`         | Team with access to the Questmancer pilot |
| `ZLOZ_QUESTMANCER_PREVIEW_TEAM` | Team with access to the owner preview     |

For an intentional change, use the reviewed direct deployment first and then
update the matching GitHub variables. The quick guard rejects binding changes.

The run summary reports the verified commit and dispatch-to-smoke time. The
workflow's build marker contains the public commit and Actions run IDs. Hosted
smoke checks both Google and the configured email sign-in capability.

Teams Alchemy commands run from `apps/zloz-team`. The D1 migrations directory
is relative to this working directory so local and hosted checkouts agree on
the same persisted configuration.

## Identity, state and release boundary

| Item                          | Staging candidate                                                                 |
| ----------------------------- | --------------------------------------------------------------------------------- |
| Alchemy entry / stack / stage | `staging.alchemy.ts` / `zloz-team-staging` / `staging`                            |
| Alchemy profile               | `tech-radar`                                                                      |
| Public origin                 | `https://teams-staging.opsydyn.xyz`                                               |
| Google callback               | `https://teams-staging.opsydyn.xyz/api/auth/callback/google`                      |
| Public Worker                 | `ZlozTeamStagingApp`, custom domain only                                          |
| Backend                       | `ZlozTeamServer`, private Astro service binding, workers.dev disabled             |
| Persistent resources          | `ZlozTeamAuth` D1, `ZlozTeamSigningSecret`, Domain aggregate/view Durable Objects |
| Transient resources           | Diagram presence Durable Object; no durable presence content                      |
| Infrastructure state          | Cloudflare state store, separate stack/stage namespace; shared store service      |

Verify the profile is bound to the intended staging account. Retain the generated plan's actual Worker/database/namespace
IDs before activation. Stop if it changes the static workbench, another stack's
resources, an existing database's ownership, or the intended staging account. Do not adopt,
destroy, rename or replace existing resources to make a plan pass.

The state-store service is shared with existing stacks; this candidate uses a
separate stack/stage namespace. Preserve its credentials/encryption key. Alchemy
state includes signing-secret material: keep backups encrypted, outside Git and
outside review packets. Never include OAuth credentials, cookies, bearer tokens
or invitations in diagnostic evidence.

## Direct staging deploy from a worktree

Use this path to put a reviewed candidate on Teams staging during development,
including changes to Worker bindings. Alchemy builds the files in the selected
worktree, including uncommitted and untracked source. Git history and PR review
are separate steps. Use an isolated worktree so the build cannot overwrite
another session’s workspace output.

### Prepare the candidate

1. Verify that the `tech-radar` profile targets the approved Cloudflare account
   and that its existing state store and `zloz-team-staging/staging` namespace
   are available. Check this before planning because Alchemy can provision a
   missing state store during plan setup.
2. Record the branch, base commit and changed files. For an uncommitted
   candidate, retain the exact reviewed files and record their SHA-256
   fingerprint. Include untracked source and artwork. Keep credentials and
   other ignored files out of the snapshot.
3. Use the existing Teams staging Google OAuth client and callback. See
   [the dotenv example](../.env.example) for the required settings. Load the
   approved staging values from an ignored dotenv file, including
   `ZLOZ_ORIGIN=https://teams-staging.opsydyn.xyz`, `GOOGLE_CLIENT_ID`, and
   `GOOGLE_CLIENT_SECRET`. Use the same file and values for plan and apply.
4. Create a temporary `apps/zloz-team/public/teams-staging-build.json` in the
   reviewed asset build. Set `commit` to the base commit and
   `candidateSha256` to the recorded fingerprint. Track the marker separately
   from the source snapshot it identifies. Remove the local marker after
   deploying. GitHub Actions generates its own marker for a commit deploy.

These commands check and build the candidate from the worktree root.

```sh
git branch --show-current
git rev-parse HEAD
git status --short --branch --untracked-files=all
bun install --frozen-lockfile
bun run check
bun typecheck
bun run test
bun run --filter @opsydyn/zloz-team build
```

### Plan and review

Set `staging_env` to the absolute path of the approved staging dotenv file,
then run from the worktree root.

```sh
staging_env=/absolute/path/to/approved/staging.env
cd apps/zloz-team
bun --env-file="$staging_env" run plan:staging
```

The CLI pins the entry, stage and profile. The staging entry validates the
Teams staging origin and Google credentials. Preserve the deployed feature
settings unless the release explicitly changes them. Keep
`ZLOZ_STAGING_BOOTSTRAP` and `ZLOZ_QUALIFICATION_PROBE` false for ordinary
releases. Keep fixture Workers in the localhost stack.

Review every resource and binding action and record the plan with the candidate
fingerprint, adapter and core package digests, and previous serving Worker
version. Keep any state backups
encrypted and retain the existing D1 migration history. Stop on unexpected
replacements, deletions, state-store changes or changes outside Teams staging.

### Apply and verify

Once the plan is approved, use the same worktree and dotenv file.

```sh
bun --env-file="$staging_env" run deploy:staging --yes
```

The apply command computes a fresh plan. Keep the candidate and staging inputs
fixed between review and apply. If the source, configuration or baseline
deployment changes, regenerate and review the plan before applying. The
[guarded staging runner](../tools/staging-quick.ts) shows the single-process
pattern used for Moonwell. Call `Alchemist.plan`, compare the resource and
binding actions to the approved list, and call `Alchemist.apply` on that
same plan while the staging lease is held.

After apply, fetch the public marker and verify the staged app.

```sh
origin=https://teams-staging.opsydyn.xyz
curl --fail --silent --show-error "$origin/teams-staging-build.json"
curl --fail --silent --show-error "$origin/api/zloz/session"
curl --fail --silent --show-error "$origin/api/zloz/capabilities"
```

Compare the marker to the reviewed fingerprint, check for an empty anonymous
session and verify Google sign-in is configured. Read serving Worker version
IDs from Cloudflare and retain them with the plan, D1 migration record and
browser evidence. Use the feature’s hosted checks to confirm the signed-in
flow. For Moonwell, the [pilot and owner preview checks](questmancer-staging.md)
depend on which team flag is enabled.

## Alchemy beta.88 Domain move (one time)

Alchemy beta.88 hosts each Domain model in one Durable Object class. On staging, the
`ZlozDiagramsV1` model's objects are still in the classes beta.85 created. Until they
move, every quick deploy stops with `ZlozTeamServer has binding changes`. The move takes
one direct deploy, and a second only if the first leaves an old class. Staging keeps
serving throughout: the new class forwards each diagram's calls to its old object while it
copies that object's storage, then seals the old object and takes over.

How Alchemy moves them (`@alchemy.run/domain` 2.0.0-beta.88, `src/Cloudflare/Migration.ts`,
`Router.ts` and `Version.ts`):

- A deploy of the backend Worker uploads it twice. The first upload keeps the old classes
  and adds `ZlozDiagramsV1.Domain`. Between the uploads, an `AlchemyDomainMigration`
  Workflow run moves each old class's objects into the new class: the objects Cloudflare
  lists with stored data, and the objects the model's directory or its sources' histories
  name. The deploy waits for the run, 30 minutes at most by default.
- The second upload of the same deploy deletes each old class whose objects the run
  accounted for, with none skipped (`retire` in `src/Cloudflare/Migration.ts`). On staging,
  the first deploy deleted all six. A class with a skipped object stays, and a later direct
  deploy deletes it once two complete passes at least 15 minutes apart have seen it
  (`keptMovers`, `LISTING_LAG_SECONDS`).
- A deleted class's storage is gone. After the first deploy, the checkpoints below are the
  only copy of the diagrams from before the move.

There is no rollback to beta.85 once the first deploy has run, because the beta.85 backend
can't read the moved objects. Recover forward: redeploy a fix from `main`, or restore
diagrams from the checkpoints below. Never deploy a checkout from before beta.88 to staging.

Receipt retention is a separate decision. beta.88 deletes command receipts after 30 days by
default, which bounds how long an operation ID is recognised as a repeat. It is a runtime
option with no binding change, so it can ship later through the quick deploy.

### Before the first deploy

1. Create a fresh worktree at the current `main` commit, which must include `e9c175a4`
   (the beta.88 upgrade). Follow [Prepare the candidate](#prepare-the-candidate).
2. List the staging diagrams from the `ZlozTeamAuth` D1 console and keep the count.

   ```sql
   SELECT organizationId, diagramId, name, updatedAt
   FROM diagramDirectory
   ORDER BY organizationId, diagramId;
   ```

3. As an owner, download each diagram's checkpoint from its **Backup and recovery** page,
   or from `GET /api/zloz/diagrams/<teamId>/<diagramId>/checkpoint`. Record each file's
   `documentVersion` and `digest`. Store the files as
   [Logical checkpoint recovery](#logical-checkpoint-recovery) requires.
4. Record the D1 Time Travel bookmark and the serving Worker version IDs.
5. Tell staging users about the window. Create no diagrams in the 15 minutes before the
   first deploy, and make no edits until verification. Upstream advises against starting
   new aggregates just before the upgrade. Edits are safe, but they change the digests you
   compare against.

### First deploy: move the objects

Plan from the worktree root, as in [Plan and review](#plan-and-review). Expect only:

- `ZlozTeamServer`: an update with binding changes. These are the new
  `ZlozDiagramsV1.Domain` Durable Object class and the `AlchemyDomainMigration` Workflow
  created, and each old class's binding and its `DomainVersion` deleted: a retiring class
  has no binding of its own. Its exports keep every existing class.
- `ZlozTeamStagingApp`: a code update with no binding changes.
- `ZlozTeamAuth`: an update that applies `0007_agent_grants.sql`. Staging's last quick
  deploy, on 2026-12-04, recorded `0001` to `0006` as applied. `0007` only adds the
  `agentGrant` table, one index and two triggers, and changes no existing table. The
  record of the earlier migrations must stay unchanged.

Stop on anything else, especially a deleted or replaced Durable Object namespace, or a
change to Questmancer, presence or another stack. Then apply with
`deploy:staging --yes`. Keep the log: the deploy logs each phase of the move as
`Domain migration ZlozDiagramsV1.Domain: … at <n>ms`. The first upload logs
`Keeping the old Domain class …` for each old class, and the second upload's
`durable object reconciliation` line lists the classes it deleted in `deletedClasses`.

If the deploy fails or times out during the move, run the same deploy again from the same
worktree. A move that didn't finish is retried. Deploy nothing else in between.

Verify:

1. Run the checks in [Apply and verify](#apply-and-verify).
2. In Cloudflare, list the backend Worker's Durable Object namespaces and the objects in
   `ZlozDiagramsV1.Domain`. The listing lags: allow a few minutes for the count of objects
   with stored data to reach the number the move listed.
3. Download every diagram's checkpoint again. Each `documentVersion` and `digest` must
   match the recorded one. A mismatch on a diagram nobody edited is an incident: stop,
   keep the failing Worker version, and deploy nothing else.
4. Open one diagram in two browsers, make an edit, and confirm both show it.
5. Run **Deploy Teams staging** from GitHub (`workflow_dispatch` on `main`). Its guard
   passes only when the plan has no binding changes, so a green run shows staging is back
   on the quick path. It also verifies D1 and runs the hosted smoke checks.

### Second deploy: only if an old class remains

If the namespaces still include an old class, or the GitHub run reports binding changes,
wait at least 15 minutes after the first deploy's move finished. Use the same worktree,
commit and dotenv file. Plan and review as before: expect `ZlozTeamServer` binding changes
and nothing else. Apply with `deploy:staging --yes`. The deploy runs another pass and
deletes each old class that now has two passes 15 minutes apart. Its log names what it
moved and deleted. Repeat the checks above. Its migration check finds `0007` already
applied and verifies the completed state.

Record the dates, Worker version IDs, the diagram count and the digest results in
[the beta.88 release notes](../../../docs/releases/alchemy-beta-88.md).

## Agent access

[ADR 0136](../../../docs/adr/0136-admit-agents-to-zloz-rooms-through-a-scoped-mcp-endpoint.md)
lets an owner admit coding agents to a team's diagrams through one MCP endpoint,
`POST /api/zloz/agents/mcp`. Agents read diagrams and presence and announce their own
presence; they cannot edit. `ZLOZ_AGENT_ACCESS` turns it on. The **Deploy Teams staging**
workflow sets it to `true`, and its smoke check expects the endpoint to refuse a request
without a grant with `401` and `AgentGrantRequired`. With the flag off, the endpoint
answers `404`.

The flag also declares the `ZLOZ_AGENT_LIMIT` rate-limit binding (60 calls a minute per
grant), so turning it on or off is a binding change: the quick deploy stops with
`ZlozTeamServer has binding changes`. Change it with a direct deploy:

1. Prepare a candidate and plan as in
   [Direct staging deploy](#direct-staging-deploy-from-a-worktree), with
   `ZLOZ_AGENT_ACCESS=true` (or `false`) added to the same values the workflow uses.
2. Expect `ZlozTeamServer` to create (or delete) only the `ZLOZ_AGENT_LIMIT` binding
   and change only `ZLOZ_AGENT_ACCESS` in its environment. The new build marker can
   also trigger a code-only update to `ZlozTeamStagingApp`. Stop on any other change.
3. Apply, then check the endpoint without a token: `401` with the flag on, `404` off.
4. Merge the workflow's matching value. Its deploy passes the guard only when the flag
   agrees with staging.

### Try it as an owner

1. Open `/app/<team>/agents` from the team page. Create a grant with a name and an
   expiry of 1, 3 or 7 days. The page shows the token once, with the endpoint and an MCP
   client configuration. A team holds at most ten live grants.
2. Put the configuration in the agent's MCP settings yourself, outside Git. The token is a
   bearer credential: never paste it into chat, issues or logs.
3. A standard grant has four tools: `list_diagrams`, `read_diagram`, `read_presence` and
   `announce_presence`. Open the same diagram in a browser: the agent appears in **Here
   now** with its status, and the nodes it names carry its badge. Agents take at most 8 of
   a room's 32 presence places.
4. Revoke the grant on the same page. The agent's next call gets `401`.

A grant stops working when it expires, is revoked, or its owner is no longer an owner or
editor of the team.

### Review an agent's relationship proposal

[ADR 0137](../../../docs/adr/0137-let-agents-propose-relationship-decisions.md)
adds a separate permission for proposals on existing relationships. An agent can never
accept a decision, change the graph or perform a restore. Keep the staging workflow's
`ZLOZ_AGENT_PROPOSALS` setting **absent** for the first deployment. This ships the reader
with proposal writes disabled. Standard grants keep their four tools.

1. Verify the reader release and refresh any editor tabs that predate it. An older tab
   cannot decode a decision with agent provenance. Confirm standard grants still work.
2. Only in a later staging release, review a direct plan with `ZLOZ_AGENT_PROPOSALS=true`
   alongside `ZLOZ_AGENT_ACCESS=true` and `ZLOZ_DECISION_AUTHORING=true`. Expect the
   server environment change and a possible code-only app refresh for the marker.
   Follow the direct deployment checks above and match the workflow setting afterwards.
   No D1 migration is required.
3. On a disposable diagram, have an owner create a fresh grant with **May propose
   relationship decisions** checked. Existing grants cannot be upgraded. Check the
   three [additional MCP tools](../../zloz-server/README.md#agent-relationship-tools).
4. Open **Ask OPY** as an editor. Verify the named agent, its claim and evidence,
   then choose **Accept decision** or **Withdraw proposal**. A changed relationship
   prevents acceptance. Verify the result after a reload and confirm that graph export
   and Undo are unchanged. Revoke the grant and check for a 401 on its next call.

Record accepted and withdrawn counts for the ADR review. A diagram retains up to eight
agent records across all grants, including withdrawn records. The shared byte budget can
fill sooner. For rollback, disable proposal writes by removing the flag in a reviewed
direct deployment, align the workflow, and revoke proposal grants before re-enabling.
Keep the reader deployed so existing records and grant capabilities remain readable.

The local test uses a disposable Alchemy stack with all three switches enabled. From
the workspace root, after the Teams workspace dependencies have been built, run

```sh
ZLOZ_RUN_OPY_CONTRACT=1 bun test apps/zloz-team/test/runtime.test.ts --test-name-pattern 'OPY relationship decision|an owner grants an agent'
```

## Invited email sign-in

Teams staging can offer **Continue with email** alongside Google. To enable it,
set both `ZLOZ_EMAIL_SIGN_IN_TEAM` to the staging test team's ID and
`ZLOZ_EMAIL_SIGN_IN_FROM` to a sender on a domain already enabled for
[Cloudflare Email Sending](https://developers.cloudflare.com/email-service/configuration/send-bindings/).
Review the backend Worker plan for the `ZLOZ_SIGN_IN_EMAIL` binding and its
allowed sender address. Keep both settings empty to roll back the email option.
The regular Teams invitation, member records and Google sign-in remain available.

The owner creates a separate viewer invitation for each QA address. For Gmail
plus aliases, use the full address, such as `qa+moonwell-1@gmail.com` and
`qa+moonwell-2@gmail.com`. Each player opens their own link in a separate browser
profile, types the exact invited address, enters the six-digit code, and
accepts the invitation. Each alias creates its own Teams identity and role.
Returning verified members of the configured team can sign in directly by email.
First-owner bootstrap still requires the existing verified Google account.

Codes expire after five minutes and are single-use. A code has three verification
attempts. Requests and verifications are rate-limited. Keep codes, live
invitation URLs, and session cookies out of screenshots, logs, and playtest notes.

Use the Questmancer browser test for simulated delivery on localhost. For a
manual local run use `ZLOZ_EMAIL_SIGN_IN_TEAM=*` and
`ZLOZ_EMAIL_SIGN_IN_FROM=qa@example.test`. Alchemy writes local message bodies
to `.alchemy/local/email/text/` under this workspace. The wildcard is accepted
only on HTTP localhost. Qualify mailbox receipt and invitation acceptance
with the approved QA aliases before relying on staging email for the playtest.

## First owner and provider acceptance

1. The approved first owner signs in through the real staging Astro origin using
   Google. Bootstrap refuses nonexistent, unverified or non-Google identities.
2. Temporarily set `ZLOZ_STAGING_BOOTSTRAP=true`, retain a freshly generated
   operator token, review the plan and deploy that staging configuration.
3. Run the bootstrap task in preview mode, replacing examples with the approved
   operator-selected identity/team. This does not send invitations:

   ```sh
   bun run --filter @opsydyn/zloz-team bootstrap --staging --owner-email owner@example.com --name 'Staging qualification' --slug staging-qualification
   ```

   Review the returned exact email/name/slug, then repeat with `--apply`. Matching
   retries return the existing team; changed ownership/name for a slug conflicts.

4. Disable the bridge (`ZLOZ_STAGING_BOOTSTRAP=false`), remove/rotate the operator
   token, review/redeploy and verify the public bootstrap path returns 404.
5. Using only approved test accounts, qualify fresh Google login, invitation
   acceptance, wrong-account recovery, expired/cancelled invitation rejection,
   private team navigation and logout. Owners create/copy links themselves; no
   automated email or external outreach is part of this work.
6. In browser network tools, inspect cookie **attributes without recording values**:
   Secure, HttpOnly, SameSite=Lax and Path=/; confirm the Astro proxy preserves all
   Set-Cookie headers and OAuth state/callback cookies. Confirm logout invalidates
   server sessions, then retry the private page/API/feed. Record observed outcomes.
7. Repeat sign-in, team navigation, invite acceptance and recovery preview/apply
   using the keyboard. Record desktop/mobile, focus visibility, errors and any
   unobserved screen-reader evidence separately. Synthetic signed sessions do not
   satisfy these provider checks.

## Logical checkpoint recovery

Only current owners may download checkpoints or open a diagram's **Backup and
recovery** page. Download a checkpoint before release or risky authored changes;
keep the file and SHA-256 digest in an operator-controlled, access-restricted
backup location. A checkpoint contains private graph content. Its digest detects
changed canonical checkpoint content; it is not a signature or a replacement for owner authorization.

To rehearse recovery: retain a checkpoint, make an acknowledged edit, upload the
checkpoint, inspect its target/version/counts/digest and choose Preview. Apply
creates a new canonical document version with advanced field clocks and cleared
Undo. It preserves consumed IDs/tombstones and the server event/receipt history.
It never rewinds SQLite or overwrites another version without checking it.

If the diagram changes after Preview, recovery conflicts: inspect the new graph
and create a fresh preview/operation ID. If the result is unknown, retain the exact
preview and retry Apply; never change a payload under the same operation ID.
Download the canonical export after recovery and compare it with the retained
graph. Reload another authorized browser and confirm the same recovered graph.
Retain hosted versions/digests and observed results; local restart proof is not
hosted restore proof. A full D1/DO disaster restore remains a separate incident
operation requiring exact provider resource and recovery-point review.

## Migration and rollback

Auth D1 migration files are unchanged by M4. Inspect Alchemy's intended additions
and the actual hosted migration history before deployment. Preserve existing
migration files and the generated signing secret. Record a D1 backup/recovery
point and representative authorized diagram checkpoints before release.

M4 adds the persisted `RecoveryDecided` event. After the first recovery, an old M3
backend may not decode that event. Roll back UI/routes while retaining the M4
aggregate/view decoder and existing DO class identities. Never downgrade the
backend across that compatibility boundary, delete DO namespaces/D1 rows or reset
state to force a rollback. Disable staging access for an unresolved incident and
retain data plus the failing Worker version for diagnosis. Verify current graph,
old exact retries and fresh auth after any compatible rollback.

## Cost qualification

Hosted cost has not been measured. Record pre/post workload deltas for public and
backend Worker requests/CPU/errors, Domain/Presence DO requests and billed active
duration, SQLite rows/storage, D1 rows/storage and logs. Include reconnection and
live membership checks: one authored edit is not one billed request. Measure an
idle connected browser too; the Domain transport's hibernation behavior has not
been established, so do not budget idle sockets as free.

Cloudflare's published paid Workers baseline is $5/month with included usage;
DO request and active-duration rates are additional after their allocations.
Price the **whole account's** usage and allocation contention, not each stack as
if it owns a new free allowance. Reference current
[Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/),
[DO pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)
and [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/).
Pricing was checked during M4; recheck before activation.

Use measured deltas per editor-hour and per accepted edit, multiplied by the
operator's stated monthly active-editor hours/edits, plus observed idle-duration,
storage and log costs. Record all assumptions, regional latency and the accepted
monthly budget. No monthly traffic assumption or spending budget has been
approved, and no cap is automatically enforced by this application. Keep hosted
cost acceptance open until measured and accepted; pause expansion for unexplained
cost growth, isolation/revocation failures or accepted-edit loss.

## Repeat local artifact and load qualification

```sh
bun run --filter @opsydyn/foldkit-zloz-alchemy build
bun run --filter @opsydyn/foldkit-zloz-alchemy test:package
bun run --filter @opsydyn/zloz-team qualify:packed
bun run --filter @opsydyn/zloz-team qualify:load
```

The collaboration package test installs the tarballs with npm, checks recovery
under Node and Bun and writes `zloz-m4-packed-consumer.json` in the operating
system’s temporary directory. Run the native rehearsal with the same temporary
directory. It installs the same tarballs with Bun, checks the frozen lockfile,
loads both Alchemy beta.88 provider layers and restarts its own local workerd.
Check `zloz-m4-packed-native.json` for the installer, runtime and recovered state.
It deploys nothing remotely.

The native check covers Bun only. On 11 December npm 11.12.1 rejected the
private Cloudflare stack on Effect 4.2.1. Alchemy beta.88 requires Effect
`~4.2.0`, while `@distilled.cloud/cloudflare@1.0.0-rc.23` requires `~4.1.7`.
Keep that npm compatibility check open until the peer ranges agree and a clean
install can start the Worker and pass the same restart check.

The load test freezes five isolated Chromium sessions, 250 nodes/500 edges,
1,200 planned rename edits at aggregate 10/sec over 120 seconds, with one pending
write per writer. It uses each browser's authenticated HTTP boundary and checks
all five actual DOMs; the separate native UI suite covers gesture-to-command
translation. A single originating browser monotonic clock measures submission to
all-peer DOM acknowledgements. Missing/busy/rejected/timeout samples remain in the
population, with infinite latency for missing renders. Thresholds: p95 <1,000ms,
catch-up <10,000ms after a peer stalls beyond 128 receipts. Record every failed run.
Freeze source files and builds during this dev-server measurement: HMR navigation
invalidates a run. The report is local synthetic-session evidence, not a hosted
capacity, Google OAuth or market-acceptance claim.

## Shared assessment release gate

Shared authoring adds `AssessmentDecided` to the existing diagram event stream,
optional assessment state and a public frame field; it adds no D1 migration or
new DO identity. Deploy the compatible backend first, then frontend. Verify an
existing staging diagram before new authoring: legacy document-only snapshots
must still read. Exercise owner/editor concurrent revisions, viewer/outsider
refusal, exact retries after response loss, stale graph review and preservation
after recovery. Use approved accounts only. Local synthetic browser/restart
results do not replace these hosted gates or qualify assessment-heavy fanout.

Once an assessment event is durable, retain its decoder and aggregate state on
backend rollback. Do not deploy an older graph-only backend or delete provider
state to roll back this feature. Frontend rollback can leave assessment records
intact. Graph checkpoint downloads remain graph-only and are not an assessment
backup; do not promise them as full workspace recovery. Keep the deployment
forward-compatible until assessment archival/backup is separately implemented.

## Checking D1 read volume

Compare equal numbers of signed-out GET requests to `/api/zloz/session` in
separate, quiet, whole-minute UTC windows. Verify each returns 200, null and
no-store. Compare D1 queries, rows read and rows written alongside Worker
requests and errors. Allow for analytics sampling and ingestion delay.

Better Auth validates the schema on first use per auth service and again on
the first use after five minutes. Only the successful check time is reused.
Keep migration checks in the release process. After an out-of-band schema
change, a warm service may take up to five minutes to detect drift.
Session and access checks still run on demand.

Check board presence separately. Active boards sample every three seconds.
After 15 seconds idle, visible boards send every third tick. Hidden boards
stop sending presence and resume immediately when visible. Recovery still
runs on each available tick, subject to browser background throttling.
