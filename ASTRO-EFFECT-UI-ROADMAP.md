# Astro and Effect UI roadmap

31 December 2026 · [Effect UI programme](EFFECT-UI-ROADMAP.md) · [Renderer guide](packages/astro-effect-ui/README.md)

Keep Astro in charge of the request, layout, metadata, navigation and the decision to
hydrate. The renderer translates props, slots, state and lifetime between the hosts.
Each Effect UI component owns its model, commands and subscriptions. Use static HTML
when there is no browser work.

## Baseline and priorities

The review started at [10084fba](https://github.com/opsydyn/fold-kit-experiments/commit/10084fbae30801d92d59283090a311b487512988).
The original baseline used Astro 7.5.1 and Effect 4.2.2. An isolated build with
[Astro 7.5.7](https://github.com/withastro/astro/releases/tag/astro%407.5.7) and
[Effect 4.2.3](https://github.com/Effect-TS/effect/releases/tag/effect%404.2.3)
passed all 44 renderer tests, yet three browser engines reproduced lost input and
empty islands. The [January assessment](docs/assessments/2027-01-01-effect-ui-4.2.3.md)
covers the move to Effect 4.2.3 with Astro held at 7.5.1.

| Phase | Priority | Outcome                                                                              |
| ----- | -------- | ------------------------------------------------------------------------------------ |
| 0     | P0       | A first click works, absent roots recover and the installed package can be verified. |
| 1     | P1       | Navigation, startup and failure have predictable lifetimes.                          |
| 2     | P1       | Likely interactions are ready in time and optional charts stay cheap to ignore.      |
| 3     | P2       | An author can detect mistakes from a clean consumer with actionable diagnostics.     |

A checked item records a verified change in the repository. Registry, CI and app
rollout are separate gates. [PR #341](https://github.com/opsydyn/fold-kit-experiments/pull/341)
and the [persisted label regression](https://github.com/opsydyn/fold-kit-experiments/pull/341#pullrequestreview-6578105049)
remain with **frappe64**. Review that change separately. Keep the work below independent
of its ID strategy.

## Phase 0 · First interaction and package delivery

### Activation

- [x] Reproduce a first click on a counter nested inside an interaction card. With
      either `client:interaction` or `client:load` on the counter, require 3 → 4 → 5
      after two presses. The interaction pair must still be lazy before the first press.
- [x] Wake waiting interaction parents, start downloads together and adopt from the
      outside in. Give each click a single owner. Discard stale input on failed or
      cancelled activation and preserve native links and form edits.
- [x] Mark absent server roots, including the component inside a slot wrapper. Start
      browser recovery without an input target. Keep an ordinary parent with a
      child fallback lazy. Preserve the existing static build and request behavior.
- [x] Exercise the [packed pages](packages/astro-effect-ui/test/compat/fixture/src/pages/activation.astro)
      in Chromium, Firefox and WebKit. Include JavaScript-off checks for SSR and
      [empty slots](https://github.com/opsydyn/fold-kit-experiments/pull/342).
- [x] Confirm the [browser job](.github/workflows/ci.yml) on hosted CI across Astro 5, 6 and 7.

### Release and adoption

On 1 January 2027 [#347](https://github.com/opsydyn/fold-kit-experiments/pull/347)
landed the gallery improvements and recovery fixes. After [main CI](https://github.com/opsydyn/fold-kit-experiments/actions/runs/53183314269)
passed on `cead3c1b`, the [Astro publisher](https://github.com/opsydyn/fold-kit-experiments/actions/runs/53184313482)
verified the packed pair, registry renderer and registry pair on Astro 5–7 with
Chromium, Firefox and WebKit. Both npm tarballs matched the SHA-512 hashes
from the local rehearsal. Both packages have `1.0.0-next.8` on `next`.
The renderer also owns `latest`. The stable forwarder remains at `2.0.0` and
pins `1.0.0-next.6`. Seven apps and the starter use the new renderer.
For rollback restore the catalog, renderer manifest, exact forwarding dependency,
starter and lockfile to next.7 together. The gallery supports both versions.

- [x] Compare installed JS, declarations, exports, peers, versions and the exact
      forwarding dependency against the staged build. Exercise the integration,
      `/component` and `/runtime` through both entry points and verify one shared Effect.
- [x] Add [registry verification](tools/astro-compat.ts) with no overrides for either
      product. Use the old archive as a negative control. The packed test still needs
      an override because Bun resolves a file tarball separately from an exact registry pin.
- [x] Verify cold development startup for both entry points. Astro 5 reloaded
      the page when Vite discovered the forwarder, losing the first click. Serve
      both packages directly. The [browser test](packages/astro-effect-ui/test/compat/fixture/browser.mjs)
      requires one document request and a surviving edit. Each Astro major starts
      with a cold optimizer cache, shared by subsequent browsers in that run.
- [x] Designate one publisher for a new, immutable standalone renderer version.
      Keep the existing [train](.github/scripts/effect-ui-next.mjs) from publishing
      the same version. Retain main CI, integrity, provenance, peer and tag checks.
      Qualify the archive before any promotion. Leave unrelated packages alone.
- [x] Allow the new registry renderer to be checked against a packed forwarder
      before publishing the forwarder. Both registry modes disable Bun overrides.
- [x] Release the forwarding package with the exact verified renderer dependency.
      Run registry verification from the release commit. Update the catalog and lockfile,
      then test the actual apps with frozen installs. Drop the [web workaround](apps/web/astro.config.ts)
      only after a cold visit and first edit pass. Roll back by restoring the prior pins.

### How to verify

Run from the repository root. The browser check uses the Playwright version in
the catalog. The first two commands cover the local build. The third checks the
published renderer against the forwarding candidate. The last checks the
published pair. Both registry checks should reject the old renderer at this baseline.

```sh
bun run --filter @opsydyn/astro-effect-ui test
ASTRO_COMPAT_BROWSER=chromium,firefox,webkit bun run ci:astro-compat
ASTRO_COMPAT_BROWSER=chromium,firefox,webkit bun tools/astro-compat.ts --registry-renderer
ASTRO_COMPAT_BROWSER=chromium,firefox,webkit bun tools/astro-compat.ts --registry
```

The `astro-ui-next` workflow is reserved for this immutable pair. A future
release needs a new version and reviewed tag preconditions. Use `[hold deploy]`
in a main merge message to skip automatic deployments for that commit.
Manual dispatch remains available.

## Phase 1 · Lifetimes and recovery

- [x] **Interrupt the active mount on unmount.** In a simulated DOM, delaying Layer
      startup 180 ms and queuing A → B → C before removal initialized all three after
      removal. Cancel pending starts, coalesce superseded props and test one finalizer
      per acquisition under real navigation. No stale DOM writes or commands.
- [x] **Keep edits on persisted roots.** Navigating from A 1 to B displayed B 0
      on the retained element. Use Effect UI’s `Root.setProps` for unchanged identity
      and live props in the [slot wrapper](packages/astro-effect-ui/src/slots.ts).
      Require B 1, A 1 with `transition:persist-props`, deliberate resets through
      `onPropsChange`, retained focus and slot reconciliation. Offer a migration path
      for consumers relying on the [documented reset](packages/astro-effect-ui/README.md#kept-islands).
- [x] **Preserve a useful failure view.** Empty client-only fallbacks and failed
      remounts get an alert. Restore matching native text controls from their DOM
      values, leaving form defaults intact and excluding passwords and files.
      The [packed recovery test](packages/astro-effect-ui/test/compat/fixture/browser.mjs)
      corrupts the state during simulated composition and verifies an outer reset.
      This preserves the unfinished value. A native IME session cannot transfer to
      a replacement node. Measure snapshot costs before replacing the markup backup.
- [x] **Separate startup from rendering.** A shared server Layer has its own
      deadline. Concurrent callers share startup, an aborted caller leaves its
      peer running and a failed acquisition can retry on a later request.
      [Lifetime tests](packages/astro-effect-ui/test/startup.test.ts) cover separate
      request props, shutdown and restart. The generated server entry registers a
      hot disposal callback. Keep request data outside the shared Layer.
- [ ] **Isolate host assumptions.** Cover the private prerender lookup, Astro island
      attributes, slot representations and deferred paths in the supported matrix.
      Verify freshness for prerendered, live and cached responses. Leave streaming
      and slow page sections under Astro’s control until timing data justifies a change.

## Phase 2 · Interaction performance

The local static gallery contained 48 islands and 205,426 gzip bytes of HTML.
Only 8,317 characters were serialized Effect state. Profile SVG and repeated markup
alongside JS. An isolated counter showed a different cost, with 80,508 gzip bytes
of external JS for the first interactive root. Keep [adapter size checks](packages/astro-effect-ui/etc/bundle-budget.json)
and add page-level budgets. Focused arrow replay increased the directive to
1,580 gzip bytes. Cap it at 1,600 bytes and retain the 2,500 byte client limit.

| Monthly figures experiment            | JS before input | Median hover to DOM readout |
| ------------------------------------- | --------------: | --------------------------: |
| Cold interaction, five runs           |             0 B |                    540.4 ms |
| Parallel imports on intent, five runs |             0 B |                    384.8 ms |
| Preload when visible, three runs      |       149,527 B |                      1.1 ms |
| Hydrate near visibility, three runs   |       149,527 B |                      1.5 ms |

These were fresh headless Chromium contexts at 100 ms latency and 5 Mbit/s,
with no CPU throttling. The two early policies had 1.5 seconds of viewport lead.
The parallel prototype used build-specific file names and added 295 gzip bytes of HTML.
These measurements end at a DOM mutation. Collect real mobile paint timings separately.

- [ ] **Select directives by input.** Keep static content static. Prefer
      `client:load` for essential first-screen controls and `client:visible` with a
      measured margin for keyboard-critical content. Reproduce a quick focus and
      ArrowRight, which missed its first readout in one cold trial. Test resting
      `pointerenter`, departure before adoption, pen and touch. Preserve the
      [gallery’s hover recovery](apps/web/src/ui/inspect-chart/pointer.ts).
- [ ] **Prototype parallel discovery from the build graph.** Use deduplicated static
      imports with base paths, CDN and CSP coverage. Skip dynamic imports. For this
      [gallery](apps/web/src/pages/charts.astro) aim for a cold median below 400 ms,
      zero early external JS and at most the original 12 requests and 149,527 gzip bytes.
      Recheck on mobile, on warm caches and after navigation before enabling it broadly.
- [x] **Reduce the downloaded graph for fixed bars.** Try server-computed geometry plus minimal
      inspection data for fixed charts. Keep interactive editors fully functional,
      preserve D3 parity and measure HTML growth. Read immutable props directly
      where possible. Group components with shared state and lifetimes.
- [ ] **Confirm the effect on users.** Compare interaction-to-paint, activation
      errors, LCP, CLS and route bytes on the deployed candidate. Keep timing
      experiments separate from deterministic CI assertions until variance is known.

### Candidate gallery rehearsal · 1 January 2027

Built Web with the packed `1.0.0-next.7` renderer and without the explicit
Vite include. The Cloudflare asset tree contained 48 islands and 211,017
gzip bytes of gallery HTML. A cold profile edit survived adoption with one
document request and no browser errors.

To reproduce the local keyboard probe, serve the built assets with gzip.
Use five fresh Chromium contexts per variant, 100 ms latency, 5 Mbit/s and
no CPU throttling. On `/charts/`, focus Monthly figures and immediately send
ArrowRight. Measure from focus initiation until the polite live region has
text. For the prototype, visit the component and renderer modules from the
island's URLs, follow static import statements recursively and deduplicate
resolved URLs. Insert modulepreload links for that set on focus only.

| Keyboard probe            | Runs with readout | Median | Total JS requests |   JS gzip |
| ------------------------- | ----------------: | -----: | ----------------: | --------: |
| Existing loader           |               5/5 | 698 ms |                25 | 175,830 B |
| Parallel module discovery |               5/5 | 569 ms |                25 | 175,830 B |

Both variants requested two theme modules before input. The keyboard probe
includes theme JS and measures a different endpoint from the hover probe above.
The prototype alone missed the target. No deployment was used.

### Fixed bar gallery · 1 January 2027

Monthly figures, Revenue growth and Endpoint latency use the existing Viz compiler
on the server. Their SVG, summary and data table fill an Astro slot. Only a name
and ordered readouts cross as props. Effect UI owns the active index and reuses
the keyboard and pointer handlers. The [preparation guard](apps/web/src/ui/inspect-chart/prepare-bars.ts)
limits this path to one titled bar series first, at most twelve bars and optional
guides. Charts with changing geometry keep the original renderer.

The [build integration](apps/web/tools/gallery-intent.ts) follows static chunk
imports from both Astro entries and emits relative paths in gallery markup.
The first mouse hover, press or focus requests those chunks in parallel.
The two existing theme scripts remain the only early JS. There is no extra inline
script or dynamic code evaluation. Keep this scoped to the fixed gallery until
real devices, navigation, CDN and CSP policies are verified.

The original focus probe on `6e2f3c60` measured 684 ms, or 567 ms with injected
parallel hints. With fixed geometry it measured 395 ms, then 330 ms with the
built hints. Total JS fell from 25 requests and 175,830 gzip bytes to 12 and
116,228 bytes. Gallery HTML grew from 211,017 to 211,534 gzip bytes.

The [repeatable browser probe](apps/web/tools/gallery-browser.mjs) starts at
the captured input event and stops on the live region mutation. It also records
the second animation frame after mutation as a paint proxy. Five fresh Chromium
contexts per input, 100 ms latency, 5 Mbit/s and no CPU throttling.

| Input                | Median readout | Median second frame |
| -------------------- | -------------: | ------------------: |
| Focus and ArrowRight |         325 ms |              341 ms |
| Mouse hover          |         323 ms |              353 ms |
| Tap at 390 × 844     |         323 ms |              333 ms |

All 15 cold readouts took 332 ms or less. One hover second frame took 582 ms.
A repeated key and a warm reload also retained the expected readout.
Run from `apps/web` with a Playwright Chromium install or set `CHROME` to its executable.

```sh
bun run build
node tools/gallery-browser.mjs
```

The [integration check](apps/web/test/integration/gallery-budget.ts) caps the
cold graph per fixed chart at 120,000 gzip bytes and 12 scripts excluding
the shared shell, and the page at 215,000 gzip bytes. It compares the hints to
static imports in the built JS. Timing stays outside CI.

### Investigating the 582 ms hover

The original fourth hover had text at 327 ms. The remaining 255 ms elapsed
between the live-region mutation and the second animation-frame callback.
The original recording lacks a trace, so the cause and actual presentation
time are unknown. Measure those stages separately before changing hydration.

Cold Monthly figures probes used the network settings above. Each row used
fresh Chromium contexts, verified January's value and sibling dimming, and
checked the script request ceiling. Timing results exclude tracing runs.

| Renderer | Trials | CPU         | Readout median / p95 | Second frame median / p95 / max |
| -------- | -----: | ----------- | -------------------- | ------------------------------- |
| next.7   |    100 | normal      | 322 / 333 ms         | 350 / 366 / 367 ms              |
| next.8   |    100 | normal      | 320 / 327 ms         | 350 / 352 / 367 ms              |
| next.8   |     30 | 4× slowdown | 339 / 342 ms         | 370.5 / 373 / 374 ms            |

At normal CPU on next.8 the median last JS response was 304 ms, adoption
319 ms and readout 320 ms. A separate 30-run Chromium trace series found a
Paint event within 1 ms of each mutation. A trace Paint event records browser
work and cannot confirm when a specific pixel appeared on a physical display.
The spike did not recur. Keep monitoring outliers without changing the
loading policy on the strength of this single observation.

From `apps/web` after a production build, run the following probes separately.

```sh
GALLERY_INPUT=hover GALLERY_TRIALS=100 GALLERY_SAMPLES=1 node tools/gallery-browser.mjs
GALLERY_INPUT=hover GALLERY_TRIALS=30 GALLERY_CPU_RATE=4 node tools/gallery-browser.mjs
GALLERY_INPUT=hover GALLERY_TRIALS=30 GALLERY_TRACE=1 node tools/gallery-browser.mjs
```

The probe prints JSON automatically above 400 ms. For a recurrence compare
network completion, adoption, readout, both callback times, frame timestamp
spacing and overlapping long tasks. Trace mode adds timeline rows with event
name, start relative to input and duration in milliseconds. Keep trace runs
separate because instrumentation can affect timing.

### Production delivery experiment · 1 January 2027

On Web at `e69c3f34`, all ten fixed-bar modules started together on input.
The largest module was an immutable Cloudflare cache hit. Html and the client
accounted for about 116 KB of the 121 KB encoded graph. In four throttled
hover traces the last JS response arrived 533–825 ms after input. More
parallel hints at the same instant cannot recover that time.

The candidate uses a 480 px vertical margin around the three fixed charts.
It requests their shared modules once and leaves activation to Astro.
This changes the original zero-early-chart-JS goal. At 1280 × 720 the first
chart starts around y=760 and can trigger the entire download on page load,
even for someone who never interacts. At 390 × 844 it starts around y=2164.
Save-Data and browsers without IntersectionObserver keep intent-only loading.

Median time from input to the second animation frame in ms, five fresh
Chromium contexts per cell. The candidate ran in a private browser against
the deployed assets. The network varied between series. These are synthetic
measurements and the frame callback is a proxy for presentation.

| Delivery and network                           | Keyboard | Hover | Tap |
| ---------------------------------------------- | -------: | ----: | --: |
| Deployed, 100 ms and 5 Mbit/s                  |      441 |   749 | 548 |
| Candidate, same limits, immediate              |      451 |   335 | 413 |
| Candidate, same limits, 500 ms after scrolling |       44 |   216 |  65 |
| Candidate, native connection, immediate        |      169 |    99 | 433 |

With the extra 500 ms, 14 of 15 samples were below 400 ms. Immediate
throttled input cleared it in only 8 of 15. Keep the target open. Report
the lead time and connection separately. Check LCP and bytes before
extending this policy to other charts.

From `apps/web`, run these against the currently deployed version.
Omit `GALLERY_LIVE` for the local build. JSON samples include resource
timings relative to input, with negative starts for earlier requests.

```sh
GALLERY_LIVE=1 GALLERY_SAMPLES=1 node tools/gallery-browser.mjs
GALLERY_LIVE=1 GALLERY_LEAD_MS=500 node tools/gallery-browser.mjs
GALLERY_LIVE=1 GALLERY_NATIVE=1 node tools/gallery-browser.mjs
GALLERY_LIVE=1 GALLERY_SAVE_DATA=1 node tools/gallery-browser.mjs
```

## Phase 3 · Authoring and diagnosis

The isolated starter passed frozen install, check, tests and build on Node
24.15.0. All three browsers displayed Count 3 without JS and Count 4 after
one click with JS enabled. The registry Web profile retained its first edit
after a cold start with the explicit optimizer include removed.

The packed suite runs positive and negative template checks. Runtime tests
reject fractional integers, exercise failed startup and concurrent request
cancellation, and check that diagnostics omit the rejected value.

- [ ] Run `astro check` on positive and negative `.astro` fixtures from a clean
      consumer. Test required props, directive options, refined values, renderer
      hints, named slots and both package imports. A fractional `Schema.Int` passed
      template checking and SSR. Decode unknown data once in frontmatter.
- [ ] Diagnose missing or wrong-side runtime modules at build time. Include the
      component and field path in development warnings. Keep service details and
      private data out of client code and diagnostics. Test Windows and POSIX paths.
- [ ] Add development-only timing for load, ancestor wait, startup, adoption,
      first update and teardown. Verify production output and bundle budgets.
- [x] Qualify the [starter](skills/astro-foldkit/assets/counter/) against the
      published package and align examples, slot behavior, actual replay guarantees
      and supported Node versions with the installed consumer.
