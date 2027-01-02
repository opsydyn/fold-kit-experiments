# Złóż interaction roadmap

Measurements began on main `3a7864bf`. The [workbench](https://zloz.opsydyn.xyz/) and Teams consume
[Złóż 1.0.0-next.7](https://github.com/opsydyn/fold-kit-experiments/actions/runs/53284546014), Astro Effect UI 1.0.0-next.8 and Effect 4.2.3.
[Effect qualification](docs/assessments/2027-01-01-effect-ui-4.2.3.md) covers controlled
inputs and camera comparisons. Keep the fixed-bar gallery policy separate. The editor
needs its first island immediately.

## P0 · 0 · Reproducible measurements

- [x] Record the build identity, cold and warm first canvas, JS request count and
      compressed bytes. Measure failure recovery separately from successful startup.
- [x] Exercise the 320-node chooser and camera, then drag 100 and 1,000 nodes
      in flat and nested groups. Verify effects as well as time. Keep timings advisory.
- [ ] Repeat on physical mobile and trackpad hardware. Record distributions, device,
      connection, focus, frame pacing, LCP and layout shift. Animation callbacks are
      proxies for presentation.

## P0 · 1 · Open a usable editor

- [x] Start static imports with the document, preserving Astro's client:load.
      Do not fetch optional layout engines. Verify the final graph against built assets.
- [x] Give a stalled or offline first load a recovery action outside the failed
      island. Keep late success, identity retry and runtime errors distinct. Never
      reload a working diagram automatically.
- [x] Target local cold canvas under 800 ms at 100 ms and 5 Mbit/s, warm under 400 ms
      and initial JS below 250 KB gzip. Preserve immediate access to core editing.
- [ ] Repeat against deployed assets and measure first use of each specialist panel
      on slow connections before splitting the shared tools chunk further.

## P0 · 2 · Smooth group interaction

- [x] Reduce document ownership and canonical comparison during move previews.
      Keep all commit checks, live permissions, source revisions, geometry constraints,
      cancellation and one Undo unit. Compare results with the full planner.
- [x] Exercise 50, 500 and 1,000 moving nodes with allowed and denied moves,
      including live permission revocation and one-step Undo.
- [ ] Bound work to changed roots, descendants and affected edges where possible.
      Preserve parent expansion, collapsed groups, pinned focus and hit testing.
      Profile the remaining scene construction before adding culling or lazy views.
- [ ] Aim for median drag steps at most 17 ms for 100 nodes and 33 ms for 1,000.
      Report tails separately. Check release and Undo latency independently.
- [x] Verify a packed candidate before proposing any package adoption.

## P0 · 3 · Canvas first

- [x] Reclaim at least 320 px for the canvas at 390 px viewport width.
- [x] Verify selection, focus return, Escape, skip navigation and opening controls
      with reduced motion in Chromium at phone sizes.
- [ ] Validate keyboard-only task completion, touch exploration and VoiceOver
      on hardware, including pickers, alerts and switching tools.

## P1 · 4 · Find and edit

- [ ] Group tools by Create, Inspect, Review and Share. Prototype searchable commands
      and an accessible list alternative. Compare native select with Effect UI Combobox
      before replacing it. Keep disabled reasons and selection through filtering.
      Target under 50 ms median on a 4× slowed CPU. Qualify VirtualList on long lists only.

## P1 · 5 · Collaboration

- [ ] Test confirmed, pending, reconnecting, blocked and denied states with five
      editors. Keep selection, drafts and viewport across handoffs. Verify agent attribution,
      role changes mid-gesture, no duplicate writes and local feedback below 50 ms.
      Authenticated Teams and real network interruptions require separate evidence.

## P1 · 6 · Developer experience

- [ ] Extract pure transitions for document, gesture, inspector and feed lifetimes
      behind the existing message boundary. Extend lazy reuse and accessible-name tests.
      Keep DevTools local and exclude sensitive payloads. Publish repeatable evidence
      for packed consumers and update the [Effect UI roadmap](EFFECT-UI-ROADMAP.md).

## Starting evidence

On 1 January, six cold Chromium runs per variant against the public editor gave a
median first canvas of 1,195 ms and 994 ms with earlier discovery, nine JS requests
and about 336 KB encoded. The 320-node target filter made no canvas mutations.
Group drag step medians were 33 ms on 100 flat nodes and 134/133 ms on 1,000
flat/nested nodes. A separate profile pointed to portable-data ownership and
canonical equality. Blocking the editor entry left “Preparing workbench…” without
a recovery button after ten seconds. At 390 px the open sidebar left 199 px
of canvas and collapsing it gave 326 px. These are synthetic observations.

## Local P0 results · 1 January 2027

Chromium 156.0.8078.4, loopback gzip, five fresh contexts with 100 ms latency and
5 Mbit/s followed by a second visit in each context. First canvas means the
surface exists in the DOM. The original median was 1,011 ms cold and 140 ms warm.
Preloading alone with the published core reached **883 ms cold and 134 ms warm**.
It fetched nine JS modules totalling 327,364 gzip bytes, with zero warm JS transfer.
Static discovery saved a round trip.

### Canvas and specialist tools

The full nine-page build with the published core now reaches **753 ms cold**
(770, 753, 757, 750, 747) and **131 ms warm** (131, 129, 137, 132, 130).
Build HTML fingerprint `57ca01adba64ae24` requested eight modules, **246,851
gzip bytes** and zero warm JS transfer. The browser probe enforces fewer than
250,000 encoded bytes and at most eight distinct modules. Timings stay advisory.

The first split alone measured 272,464 bytes. The published library puts many
exports into a few files. Giving the secondary routes a separate Vite module
identity lets the bundler remove group and history code unused on the landing
page. This trades some cross-route cache reuse for a smaller editor. The probe
also opens Connections, History and Groups and checks hydrated surfaces.

Canvas input, Add, Undo, placement, search, theme and sidebar collapse share
transitions with the full editor. The first other action loads **55,992 gzip
bytes** once, shared by review, export and specialist controls. The scoped
command owns the import. Only the mounted client keeps its result. The browser
probe checks that Add works before and during loading, stale intent cannot
overwrite a changed diagram, and a failed download can be retried without losing
edits. It also switches among History, SVG, PNG, packet and domain reviews.

The editor import failure reproduced before the recovery change. Blocking that
entry now gives a reload link after five seconds. A late response removes the link
without reloading and disabled JavaScript gets a separate explanation. At 390 × 844
the canvas starts at 326 px. The existing toggle still expands and returns focus.
The 320-node search changed 321 options to nine and back without a canvas mutation.
Across 60 inputs each the default camera reached the next callback in 31.8 ms for
pan and 49.7 ms for zoom (medians). Listener to DOM took 5.4 and 5.6 ms.

### Group translation

The demo normally loads the published archive. Compare it with a separate Astro
build resolving the local core and Effect UI entry. The default build is unchanged
by this comparison. The workspace baseline before the package change also took
133/134 ms at 1,000 nodes. These measurements predate the next.7 release.

| Fixture      | Steps | Published step → workspace step | Pointer to DOM | Workspace max step | Release | Undo |
| ------------ | ----: | ------------------------------: | -------------: | -----------------: | ------: | ---: |
| 100 flat     |    30 |                         33 → 33 |     11.7 → 3.6 |                 34 |      31 |   37 |
| 100 nested   |    30 |                         33 → 33 |     12.1 → 1.6 |                 35 |      34 |   36 |
| 1,000 flat   |     8 |                        134 → 33 |    107.7 → 6.7 |                 61 |      66 |   53 |
| 1,000 nested |     8 |                        133 → 33 |      111 → 7.2 |                 61 |      67 |   86 |

Times in ms. Step and pointer-to-DOM columns compare medians. A step includes the
driver, input dispatch and next animation callback. Release includes two callbacks.
Release and Undo are single workspace observations per drag. The serial driver can
mask improvements at 100 nodes. Test sustained input separately. These are single
node moves in the group surface, not multi-selection or protected-board results.

After hydration, reuse the source document owned at drag start. Preview ordinary
moves by translating the roots and descendants and sharing all unaffected geometry.
Movement and transaction policies, parent expansion, extents and uncertain bounds
fall back to the full planner. Release always replans against the live document.
Do not treat previews as publication authority.

### Packed core qualification

The local `@opsydyn/foldkit-zloz@0.13.0` archive passed package checks and
the separate npm consumer tests for Node, Bun and TypeScript. The native
fixture checks restored document ownership, shared edges, zoomed group and
child translation, live veto, preview parity and Undo.

The browser consumer copies only the native fixture into a temporary project,
installs the archive with npm, compares the lockfile integrity to the supplied
bytes and builds with Astro 7.5.1, adapter next.8 and Effect 4.2.3. Tested integrity
`sha512-waCdXk5A02voEDzkwQYxDx8dL8qG/aiTTu/rgEqNRyEcA3mUuRp45zQ1I9coRzfwo2jGylYJq6zV9zaDXC6wpg==`.
No catalogue or publication change.

| Fixture      | Sustained published → packed | Packed max | Serial step | Pointer to DOM | Release | Undo |
| ------------ | ---------------------------: | ---------: | ----------: | -------------: | ------: | ---: |
| 100 flat     |                      17 → 17 |         19 |          33 |            2.9 |      31 |   35 |
| 100 nested   |                      17 → 17 |         19 |          33 |            3.2 |      33 |   37 |
| 1,000 flat   |                      50 → 17 |         20 |          33 |            7.0 |      68 |   86 |
| 1,000 nested |                      51 → 17 |         19 |          33 |            6.9 |      65 |   54 |

Times in ms. Sustained measures median intervals between visible position
mutations under 30 consecutive pointer moves without the serial probe’s
extra callback. All 30 updates arrived in every scenario. DOM timing does
not establish physical display cadence. The 100-node serial step remains
above 17 ms.

### Release and Undo · 2 January 2027

Compare the packed archive from main at `4cb8582c` above with the candidate
`sha512-mRcjcDP//azIfjHkgzuN4M9fb2EbTNGDWjLhfcpEHexgYBe7x0x8ZeGnz6XQD1J0erm0yoKiAoJPUqO8pjaTcQ==`.
The same isolated Chromium fixture ran ten additional drag and Undo cycles
after the serial and sustained probes. Each move must preview, commit one
revision with one history entry and restore the original position in the next
revision. The browser measures pointer release or Undo click to the revision
attribute mutation. These intervals exclude driver waits and do not measure paint.

| Fixture      | Release median (ms) | Undo median (ms) | Candidate max release / Undo (ms) |
| ------------ | ------------------: | ---------------: | --------------------------------: |
| 100 flat     |         19.8 → 19.0 |        2.3 → 0.8 |                        21.8 / 2.3 |
| 100 nested   |         20.3 → 17.3 |        2.5 → 0.9 |                        23.1 / 1.3 |
| 1,000 flat   |         55.8 → 26.8 |       21.1 → 6.1 |                        28.2 / 6.7 |
| 1,000 nested |         57.3 → 27.3 |       21.5 → 6.0 |                        28.5 / 6.8 |

History can retain a previously validated immutable document. Restored values
still cross the ownership boundary. Edits pass the complete document codec
before sharing identical nodes and edges. The policy check reuses the entity
diff within one transaction. An empty diff still requires full comparison to
detect ordering and viewport changes. The full validation pass scales with
document size. Profile larger moves and protected boards before setting a gate.

### Larger moves and protected boards · 2 January 2027

Run the packed probe below on the release/Undo archive and on
`sha512-6FLFvzU3ZRPJSyXnu+H0079A5F6aztwSjpaE09ixisF/guVSFR5/yMyMF9m0Uoq388kaZI8AjP83+3m/yh/PZA==`.
The Node consumer measures pointer update plus graph retrieval across 20 samples
after three warmups on the nested 1,000-node board. Each selected root includes
49 descendants. The denial is on the last moving descendant.

| Moving nodes | Allowed median ms | Denied median ms | Candidate open median ms |
| ------------ | ----------------: | ---------------: | -----------------------: |
| 50           |      20.65 → 0.09 |     20.17 → 0.07 |                     0.08 |
| 500          |      39.24 → 0.14 |     38.96 → 0.12 |                     0.14 |
| 1,000        |      60.21 → 0.16 |     59.41 → 0.16 |                     0.14 |

These are reducer timings. The browser separately dragged a boundary with all
1,000 nodes rendered, checked the positions of all 50 moving nodes and 950
stationary nodes, undid the move and confirmed a protected drag left revision
and history unchanged. Movement callbacks see changed nodes in document order.
Whole-document policies and constrained geometry still use the full planner.
Release rechecks live guards and expands parents in order with one node index.

### Mobile controls · 2 January 2027

At 390 × 844 the side-by-side layout left 199 px for the canvas after opening
controls. Stacking them gives 378 px, with 326 px when collapsed. Check
`workbench-browser.mjs` for Escape while tools load, search field handling,
focus return, persistent section and node selection, portrait and landscape
bounds and skip-link focus. This is Chromium emulation with reduced motion.
Keep the stacked layout scoped to the architecture editor. The Groups page
depends on its own fit geometry for box selection. The native Playwright suite
checks both journeys in Chromium, Firefox and WebKit at desktop and mobile sizes.

The published-core demo (HTML `80282bb127288da7`) loaded eight modules totalling
247,075 gzip bytes. Five cold runs measured 769, 754, 752, 754 and 751 ms,
with median warm startup of 138 ms. The group archive is qualified separately.

### Reproduce

Run with Node 24 and Playwright Chromium installed, or set `CHROME` to a compatible
executable. Run timing probes sequentially. The browser logs identify the generated
HTML and editor asset. Set `ZLOZ_RUNS` to adjust startup repetitions.

```sh
bun install --frozen-lockfile
bun run --filter @opsydyn/zloz-demo build
bun run --filter @opsydyn/foldkit-zloz test:package
bun run --filter @opsydyn/foldkit-zloz pack:check
cd apps/zloz-demo
node evidence/workbench-browser.mjs
node evidence/camera-benchmark.mjs
node evidence/group-drag-frame-browser.mjs
node evidence/packed-group-browser.mjs ../../packages/foldkit-zloz/dist/pack/*.tgz
node evidence/build-workspace.mjs
ZLOZ_WORKSPACE=1 node evidence/group-drag-frame-browser.mjs
```
