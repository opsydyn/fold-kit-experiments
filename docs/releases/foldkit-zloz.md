# ZLOZ npm publication

The four Zloz packages were initially published at 0.3.0. See the
[ADR 0036 execution record](../adr/0036-publish-the-zloz-package-family-to-npm.md#execution-record)
for verified registry versions. Keep registry publication evidence separate from
local package qualification for subsequent releases.

The [historical qualification receipt](foldkit-flow-qualification.md) records
the original artifacts. It does not qualify the renamed tarballs; rerun the
checks below for the Zloz package family.

## Package contract

- Scoped names include `@opsydyn/foldkit-zloz`, `@opsydyn/foldkit-zloz-elk`,
  `@opsydyn/foldkit-zloz-force`, and `@opsydyn/foldkit-zloz-mermaid`.
- ESM `.mjs` and `.d.mts`, explicit export maps and Node 22+ tooling.
- No source-only runtime export condition. Consumers use built files.
- Explicit package files: distribution, README, changelog, licence and notices.
  Tests, nested tarballs, workspace links and catalog specifiers must not ship.
- Core runtime imports work without Effect UI, Effect, ELK or browser globals.
  Effect UI and Effect are optional peers for `/effect-ui`. Import `/effect-ui.css`
  for the canvas styles.
- Optional adapters pin the Zloz core peer at the same version.
- The headless Mermaid exporter uses the core peer. Its `/effect-ui` subpath
  provides the optional review renderer. The bundle has its own version.
- The force adapter depends on FoldKit Viz. Its eligibility subpath is separate
  from the engine entry for hosts that load layout on demand.
- Existing catalogue policy, release-please changelogs and linked versions apply.
  Release-please updates that peer alongside the linked version. Breaking pre-1.0
  APIs require a minor bump.
- Publint, Are The Types Wrong and clean npm-consumer checks gate tarballs.

## Local qualification

```sh
bun install --frozen-lockfile
bun run check
bun typecheck
bun run test
bun run --filter @opsydyn/foldkit-zloz-mermaid pack:check
bun run --filter @opsydyn/foldkit-zloz-force pack:check
bun run --filter @opsydyn/foldkit-zloz-elk pack:check
bun run --filter @opsydyn/foldkit-zloz pack:check
bun run ci:foldkit-zloz
```

The core package's consumer test packs core and ELK, installs the core alone
with npm to check optional peers, then installs both tarballs with the qualified
Effect UI snapshot and Effect version. It checks core Node/Bun runtime imports,
TypeScript Bundler and NodeNext resolution, Node server rendering and real ELK
layout outside the workspace. The Node CI job targets 24; local receipts record
the actual tested runtime rather than treating that configuration as CI evidence.

The force adapter's consumer test packs its runtime dependencies and installs
the tarballs with npm in a temporary directory. It checks both entry points
under Bundler and NodeNext resolution, then executes the compiled consumer in
Node and Bun. The consumer also checks that optional UI frameworks are absent.

The resulting archives live at `packages/<name>/dist/pack/`. Install those exact
files into local consumers before publication. Package packing is local and does
not contact the registry to publish. `bun pm pack` resolves development workspace
specifiers; npm publishes the resulting archive, not the workspace source tree.

Family qualification immediately copies each checked archive to
`dist/zloz-release/candidates/`. Later adapter builds can clean the core's
`dist/pack/`; the retained copies survive that cleanup. Publication reads only
those copies after all four have qualified, and the workflow artifact retains
them together with candidate hashes and the verification receipt.

## Release action

The [1.0 migration rehearsal](../assessments/2026-11-26-effect-ui-1.0-migration.md)
uses local archives. Review and publication are separate operations. Confirm the
candidate’s upstream availability and reconcile the published Mermaid baseline
before invoking release automation.

After reviewed commits and green CI, merging the linked release PR creates the
four tags and invokes **zloz-release-train**. The train waits for successful push
CI at the exact release SHA, qualifies all archives, then publishes core → ELK →
Force → Mermaid. Each stage requires exact registry archive integrity, identity,
peer/dependency and repository/source provenance checks plus `npm audit signatures`
in a clean registry consumer. The final installed Node consumer exercises all four.
The independent **publish** workflow no longer accepts Zloz packages.

For recovery, inspect the retained `verification.json` and candidate archives in
the workflow artifacts. Dispatch **zloz-release-train** from the matching core
release tag and supply its full 40-character product commit as `source_sha`. If the
release automation itself needed repair, dispatch from trusted main with that same
product commit. The controller must have identical package/build inputs, allowing
only the six enumerated release-control/documentation paths to differ. CI must
pass on both controller and product commits. All four tags stay at the product
SHA; provenance records the actual publication source, and receipts retain both.
Manual and automatic runs share one concurrency lock.
Existing versions are verified and skipped; downstream publication stops at the
first failed barrier. New uploads can remain in npm processing for several minutes;
metadata lookup allows 120 read-only polls with five-second delays (a nominal
ten-minute delay budget), with progress in the log. The workflow has a bounded
90-minute total limit. The clean install also revalidates registry metadata with
`--prefer-online` and retries only npm's `ETARGET` processing result within the
same bounded polling policy. Permission, dependency-resolution and integrity
errors stop immediately. Install scripts remain disabled, and publication commands
are never retried.
Only registry reads/isolated installs retry. Never blindly retry an uncertain
upload, move tags, unpublish or accept a differing archive. A byte mismatch on
rebuild requires inspection of the retained candidate. See [ADR 0115](../adr/0115-serialize-zloz-publication-with-registry-verification.md).

After any package upload, resume the original workflow run so the publication
source remains the one recorded in provenance. Repair-from-main recovery is for
pre-upload failures. A different existing publication source is rejected rather
than silently adopted. Reconcile the retained archive, registry bytes and source
before resuming a run that stopped during npm processing.

Use the existing repository credential/provenance setup. This slice neither
changes credentials nor configures npm trusted-publisher settings. A future switch
to trusted publishing is a separate operational change. Verify registry integrity,
provenance and a registry-installed consumer before recording publication complete.

## Current limits

Browser automation is evidence for the recorded browsers and viewport sizes only.
Physical touch, assistive-technology review, large-graph performance and worker
bundling require their own qualification. No performance capacity claim is made.
The default ELK fallback leaves standalone Bun 1.4.4 processes alive after layout;
use Node for CLI layout jobs. See the adapter README for the observed upstream cause.

The Mermaid package is qualified with its own packed-consumer test and
workbench evidence. It participates in the same four-package qualification and linked release
metadata. This configuration does not authorize running publication.
The CLI remains a private workspace package. Its local tarballs are installation
and type-contract fixtures, not npm publication candidates.

## Scoped v3 core release

The 2026-11-15 batch is authorized for commit/push/publication after green checks;
see [ADR 0108](../adr/0108-release-the-scoped-v3-core.md). Its remaining native,
adapter, advanced-tool, performance and human acceptance limits must accompany the
release. Existing 0.4.0 tags identify previous source: release-please must issue
the next linked version rather than reusing those tags. CLI and Alchemy remain
private. Verify all four registry versions, exact core peer pins, provenance and
a registry-installed consumer before recording publication complete.

## Effect UI prerelease channel

For the four linked packages on the npm `next` channel, dispatch `publish.yml`
on main with `package=zloz-ui-next` and the full current main SHA as `ref`.
The workflow waits for that commit's push CI, packs and installs the four
candidates, then checks the registry bytes and provenance in dependency order.
For `1.0.0-next.7`, keep the force adapter's Viz dependency at the published
`1.0.0-next.6`. Each adapter pins the new core exactly. The stable `latest`
tags remain at `0.13.0`. A retry must use the same source and archives.

After registry verification update the four published catalogue URLs, the
Alchemy peer and the Bun lockfile together. Qualify the consuming apps before
deploying. Keep stable releases on the separate linked release workflow.
