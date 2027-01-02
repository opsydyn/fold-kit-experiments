# Changelog

## Unreleased

- Add native v2 audits/comparisons, mode-pinned modelling patches with atomic Apply/receipts, and C4/DDD conversion plans/Apply/portable receipts. Preserve strict v1 wrappers and validate native evidence before reopening.

- Add v2 portable capability review and mode-aware layout requests/Apply, preserving graph-and-mode Undo.

- Complete v2 history workflows: atomic/idempotent merge, guarded graph+mode restore with one Undo, full-mode history frames in v2 model sessions, pinned mixed-mode playback and side-aware ghosts. Retain incompatible cross-mode clipboard data with visible paste rejection. Legacy graph-only sessions and wire formats remain unchanged.

- Add mode-preserving v2 edition append with full archive validation, frozen output and explicit duplicate/conflict results carrying read-only comparison pins. Fix shared JSON equality for reordered distinct Unicode keys with equal locale collation.

- Add v2 mode-aware change navigation with scoped cursors, chosen-side focus, live protection reasons and native/custom controls; mode inspection emits no camera or editing event.

- Add validated v2 comparison presentation with composable mode/status text and shared inert ghosts; preserve per-layer preferences through minimal mode.

- Add immutable v2 edition comparison with explicit mode-only semantic changes, shared graph deltas and legacy rejection of explicit v2/loose comparison inputs.

- Add v2 edition-owned forking with fresh policy checks, immutable immediate-parent provenance and checkpoint mode/camera retention; compose with v2 initialization for independent target history.

- Add v2 canonical model initialization and independent read-only edition review, retaining checkpoint modes and immutable pins with fail-closed navigation and fresh history.

- Define explicit canonical v2 model/edition codecs with per-checkpoint connection mode, explicit legacy upgrade and whole-document downgrade findings; prevent current v1 writers from silently dropping explicit v2/loose snapshot intent.

- Adopt fixed editor mode in native mouse/touch wiring, snapping and activation; expose composable source/target port feedback and scope input bindings by view ID. Preserve single activation across pointer release and synthesized click.

- Adopt explicit v2 connection documents in the headless editor with fixed session mode, policy-aware creation/reconnection contexts and atomic Undo; legacy initialization remains strict.

- Add standalone v2 strict/loose connection documents, a shared port-kind matrix and explicit downgrade review. Legacy v1 codecs/initialization remain strict; explicit editor adoption is listed above.

- Add composable native external-system/hotspot/lane renderers, semantic status descriptions, scoped theme accents, live workshop role/status controls and a reusable starter. Guard port additions to portless annotations/frames; demonstrate keyboard, protection, diagnostics and Undo in the workbench.

- Define headless EventStorming external-system participants, portless hotspot annotations with authored status and organizational lane groups; add strict codecs, semantic projection and opt-in workshop conventions while preserving default packet compatibility and explicit renderer/export limits.

- Add read-only DDD current/edition review, deterministic audit comparison, composable FoldKit controls and fresh policy-aware edge/source/target navigation.

- Add headless DDD relationship audit with deterministic detached reports, current convention resolution, explicit unrelated edges and separate graph/catalogue validation; no inferred meaning or graph mutations.

- Adopt retained-layout PNG review/encoding with immutable queued route/label snapshots, independent workbench opt-in, stale-result suppression and existing pixel/byte budgets.

- Render opted-in retained SVG routes and centre-anchored labels; expose frozen geometry to vector adapters and exact-artifact review. Correct retained label bounds to use the native centre-anchor convention.

- Add opt-in detached SVG layout planning with exact-source/renderer freshness, effective route/label bounds and explicit fidelity findings; the initial writer guard is superseded by retained SVG rendering above.

- Add opt-in intrinsic C4/DDD group-heading measurement with size-free spacing specs, complete-batch validation and source/revision/renderer/visibility freshness, sharing scoped resources with edge measurement.

- Add explicit group-header layout envelopes, shared C4/DDD header geometry and atomic child-area validation without changing graph persistence.

- Add opt-in rendered label measurement with scoped Foldkit lifecycle resources, complete-batch validation, source/revision/renderer freshness and explicit re-layout.

- Add explicit composite edge-label layout envelopes, validated transient result boxes and shared view, controls, fit/reveal and culling support, preserving geometry policy and Undo semantics.

- Add native DDD read-model nodes, explicit tactical feeds relationships and framework-neutral declared-consumption resolution, reusing existing policy/editing/Undo and v1 persistence.

- Add bounded package PNG planning, exact-source review controls and optional browser encoding/download with explicit fidelity losses, cancellation and cleanup.

- Add reviewed modelling-patch controls and live policy-aware atomic Apply with retained provenance and one Undo.

- Add strict versioned patch text decoding with duplicate-key, JSON grammar/framing, finite-number and resource-limit checks.

- Add bounded data-only modelling-patch proposals, source/provenance checks and immutable dry-run previews with policy/loss findings.

- Add atomic EventStorming-to-DDD Apply with live source/consent/lifecycle/policy checks, one graph Undo and portable before/after provenance receipts.

- Add headless EventStorming-to-DDD conversion plans with pinned source provenance, whole-plan blockers and exact-plan affirmative loss consent; no Apply transaction.

- Add a pure EventStorming-to-DDD mapping preview with explicit per-ID choices, unresolved intent, DDD compatibility and prospective semantic-loss disclosures.

- Add composable DDD pattern and side-role editing controls with live policy/revision checks and native Foldkit helpers.

- Add context-map starter, semantic projection, composable connectors and participant badges.
- Allow custom semantic labels on unlabeled edges while retaining default fallback visibility.

- Add typed tactical and strategic DDD relationship contracts, pure resolution and opt-in editor policy.
- Preserve DDD descriptors across codecs, Undo and history; protect them from causal-only controls and audits.

## [0.13.1](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.13.0...foldkit-zloz-v0.13.1) (2027-01-02)


### Performance Improvements

* **zloz:** speed up group dragging and recover workbench startup ([#352](https://github.com/opsydyn/fold-kit-experiments/issues/352)) [hold deploy] ([4cb8582](https://github.com/opsydyn/fold-kit-experiments/commit/4cb8582c57741637454efab93e80fad6a318308d))
* **zloz:** speed up protected group moves and Undo, improve mobile controls ([#354](https://github.com/opsydyn/fold-kit-experiments/issues/354)) [hold deploy] ([593bd38](https://github.com/opsydyn/fold-kit-experiments/commit/593bd38576258491c92eae9b262a863c83ef5ba2))

## [0.13.0](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.12.0...foldkit-zloz-v0.13.0) (2026-12-05)

### ⚠ BREAKING CHANGES

- **zloz:** @opsydyn/foldkit-zloz-alchemy requires @alchemy.run/domain and alchemy 2.0.0-beta.88, hosts must pass `domain.handlers` to `model.layer`, and inspection accepts only the beta.88 declaration format.

### Features

- **zloz:** upgrade Alchemy to 2.0.0-beta.88 ([#317](https://github.com/opsydyn/fold-kit-experiments/issues/317)) ([e9c175a](https://github.com/opsydyn/fold-kit-experiments/commit/e9c175a48fd77261dac821319ad7fa50c5bdd637))

## [0.12.0](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.11.2...foldkit-zloz-v0.12.0) (2026-12-03)

### ⚠ BREAKING CHANGES

- the packages need effect 4.2 and import Effect UI from effect/ui. A project on the separate @effect/ui package stays on the previous release.

### Features

- build for Effect UI inside effect, as effect/ui on Effect 4.2 ([#313](https://github.com/opsydyn/fold-kit-experiments/issues/313)) ([2019162](https://github.com/opsydyn/fold-kit-experiments/commit/20191621e813eaaf79eeee8e467d8d95a3cb49ef))

## [0.11.2](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.11.1...foldkit-zloz-v0.11.2) (2026-11-30)

### Bug Fixes

- point the published READMEs at the npm releases, now the Effect UI builds ([#293](https://github.com/opsydyn/fold-kit-experiments/issues/293)) ([379ae32](https://github.com/opsydyn/fold-kit-experiments/commit/379ae321362087f9dc32f868254315a9ca17faa2))

## [0.11.1](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.11.0...foldkit-zloz-v0.11.1) (2026-11-30)

### Performance Improvements

- **foldkit-zloz:** plan a group gesture once a frame, on documents already checked ([#287](https://github.com/opsydyn/fold-kit-experiments/issues/287)) ([496a962](https://github.com/opsydyn/fold-kit-experiments/commit/496a96228e8be4326c4777cba8ee4afc16251ee8))

## [0.11.0](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.10.0...foldkit-zloz-v0.11.0) (2026-11-26)

### Features

- **zloz-team:** add shared Event Storming workshop mode ([#199](https://github.com/opsydyn/fold-kit-experiments/issues/199)) ([39e8dd2](https://github.com/opsydyn/fold-kit-experiments/commit/39e8dd2410dc7f9ecc144dc939a3ef4e2010be99))

## [0.10.0](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.9.0...foldkit-zloz-v0.10.0) (2026-11-23)

### Features

- **zloz-team:** import reviewed graphs into empty boards ([#195](https://github.com/opsydyn/fold-kit-experiments/issues/195)) ([6a8a83a](https://github.com/opsydyn/fold-kit-experiments/commit/6a8a83a4d55bba494e1fb7f97071d4ccfd164326))

## [0.9.0](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.8.0...foldkit-zloz-v0.9.0) (2026-11-23)

### Features

- **zloz-team:** add a shared node icon library ([#192](https://github.com/opsydyn/fold-kit-experiments/issues/192)) ([6581a4b](https://github.com/opsydyn/fold-kit-experiments/commit/6581a4b07dcb5fb00ea05db9e9dcc8180c46cf87))

## [0.8.0](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.7.0...foldkit-zloz-v0.8.0) (2026-11-21)

### Features

- **zloz-team:** reveal confirmed live edges ([#184](https://github.com/opsydyn/fold-kit-experiments/issues/184)) ([f95039b](https://github.com/opsydyn/fold-kit-experiments/commit/f95039b77e233ffbbc1e3d90c459c5e9ff2a1200))

## [0.7.0](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.6.2...foldkit-zloz-v0.7.0) (2026-11-18)

### Features

- **zloz:** add the Teams workspace and collaboration server ([#170](https://github.com/opsydyn/fold-kit-experiments/issues/170)) ([6d306d9](https://github.com/opsydyn/fold-kit-experiments/commit/6d306d988222d800f7a3c19c66a19988bfe1c807))

## [0.6.2](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.6.1...foldkit-zloz-v0.6.2) (2026-11-18)

### Bug Fixes

- **zloz:** preserve mouse drops after early pointer capture loss ([8137923](https://github.com/opsydyn/fold-kit-experiments/commit/81379239d8a3b84459438649b7bc634dea9fcee5))

## [0.6.1](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.6.0...foldkit-zloz-v0.6.1) (2026-11-16)

### Bug Fixes

- **zloz:** ship documentation through a verified family release train ([#156](https://github.com/opsydyn/fold-kit-experiments/issues/156)) ([51977d2](https://github.com/opsydyn/fold-kit-experiments/commit/51977d2c2c517c83c537454389c7f24689e229e7))

## [0.6.0](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.5.0...foldkit-zloz-v0.6.0) (2026-11-16)

### Features

- **zloz:** complete native v3 workflows and release qualification ([#151](https://github.com/opsydyn/fold-kit-experiments/issues/151)) ([629f7a3](https://github.com/opsydyn/fold-kit-experiments/commit/629f7a3824fe0751ca6ea816880ede1f5b4bb2ee))

## [0.5.0](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.4.0...foldkit-zloz-v0.5.0) (2026-11-15)

### Features

- **zloz:** add versioned group authoring and model workflows ([#144](https://github.com/opsydyn/fold-kit-experiments/issues/144)) ([a6c2f53](https://github.com/opsydyn/fold-kit-experiments/commit/a6c2f5344f1314e137f5d07ed03b0795e1103eb8))

## [0.4.0](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.3.0...foldkit-zloz-v0.4.0) (2026-11-15)

### Features

- **zloz-cli:** expose DDD relationship auditing ([1cff611](https://github.com/opsydyn/fold-kit-experiments/commit/1cff611454fc16a31bef341b0d50e2c4f3f7cd6a))
- **zloz-demo:** review C4 placements and exact plan losses ([8892204](https://github.com/opsydyn/fold-kit-experiments/commit/889220429dc066909fddfd125663834661ae2b78))
- **zloz-demo:** review explicit C4 mappings in the sidebar ([d47353d](https://github.com/opsydyn/fold-kit-experiments/commit/d47353d944d7c7fd82817e7661e8661191210497))
- **zloz:** add headless palette and external placement ([b40971e](https://github.com/opsydyn/fold-kit-experiments/commit/b40971e9fcf7b66bb86ff0271ac67206dcb847c0))
- **zloz:** add opt-in ELK descriptor preview layout ([26b4732](https://github.com/opsydyn/fold-kit-experiments/commit/26b47325c4538a6137a20736c49ce793addca61b))
- **zloz:** add portable authored edge waypoints ([e5218b8](https://github.com/opsydyn/fold-kit-experiments/commit/e5218b89a834066c40e10a7a2c72d466b3df5713))
- **zloz:** add read-model and declared-consumption contracts ([aaa1186](https://github.com/opsydyn/fold-kit-experiments/commit/aaa11869f03753ead54edb6f2ff73644806aa6fd))
- **zloz:** adopt loose connections in headless editor ([7c32a27](https://github.com/opsydyn/fold-kit-experiments/commit/7c32a272e87191945f1405c40d38a7820d8ae448))
- **zloz:** adopt loose mode in native port interactions ([36de608](https://github.com/opsydyn/fold-kit-experiments/commit/36de608a1a4d56c8b0e87f72b84f4ede30f9b830))
- **zloz:** adopt retained layouts in PNG review ([e9ab588](https://github.com/opsydyn/fold-kit-experiments/commit/e9ab5880b048cee20a2102603685aa09bb92e8b8))
- **zloz:** append v2 editions with explicit identity conflicts ([a5d9052](https://github.com/opsydyn/fold-kit-experiments/commit/a5d905250d384d55aca944ef1e6b5bc0d605ef33))
- **zloz:** apply DDD conversion atomically with provenance ([1c531e0](https://github.com/opsydyn/fold-kit-experiments/commit/1c531e0854543877f76e4fc04fa5a7fdda1868b4))
- **zloz:** apply reviewed C4 conversions atomically ([9732480](https://github.com/opsydyn/fold-kit-experiments/commit/973248063a03444f4d5432a290938c8480fbc125))
- **zloz:** audit declared DDD relationships ([91e4c41](https://github.com/opsydyn/fold-kit-experiments/commit/91e4c413b3d4def02986c9598bdd0abf3a50b0a7))
- **zloz:** compare v2 editions with explicit mode changes ([cc04590](https://github.com/opsydyn/fold-kit-experiments/commit/cc04590932debd2b01fb5e9535177a37c391a904))
- **zloz:** complete DDD audit review and comparison ([a04abcf](https://github.com/opsydyn/fold-kit-experiments/commit/a04abcf67f32baf3c4f9f196351d513c32b61250))
- **zloz:** complete mode-aware v2 history workflows ([031f0d0](https://github.com/opsydyn/fold-kit-experiments/commit/031f0d07281cb8633707cb27d70f04bce2a47ff0))
- **zloz:** complete native v2 authoring and review ([3ad374f](https://github.com/opsydyn/fold-kit-experiments/commit/3ad374fbb40eea89c40d1793bf88ec3a2c945327))
- **zloz:** complete reviewed patch workflow across packages and workbench ([dea131a](https://github.com/opsydyn/fold-kit-experiments/commit/dea131a0cb20118e41b6a5c56a1168a55ef32fc2))
- **zloz:** compose context map presentation and starter ([9664ab7](https://github.com/opsydyn/fold-kit-experiments/commit/9664ab7c2388507552c720b6e443ee9ab79ecff4))
- **zloz:** compose DDD relationship editing controls ([8bd3c23](https://github.com/opsydyn/fold-kit-experiments/commit/8bd3c23c24b56aa91dc4d0e6b9d806922d363469))
- **zloz:** compose guarded SVG review and download controls ([695b682](https://github.com/opsydyn/fold-kit-experiments/commit/695b682cfdb7f15482a18c652cc0a8b3f01a38b0))
- **zloz:** compose native and custom placement palettes ([5d3bdb4](https://github.com/opsydyn/fold-kit-experiments/commit/5d3bdb4540760bc170e12ae19edad0ef8cf98005))
- **zloz:** compose native and custom waypoint controls ([bdb9e41](https://github.com/opsydyn/fold-kit-experiments/commit/bdb9e413973086db07c87dda48412222250b8418))
- **zloz:** compose review packet export controls ([f23d27c](https://github.com/opsydyn/fold-kit-experiments/commit/f23d27c5abd831d21eb624d4b3930ad1a88c3c2f))
- **zloz:** compose workshop renderers and editing controls ([d4aa900](https://github.com/opsydyn/fold-kit-experiments/commit/d4aa90030dc676ab396b1082172f727708c2d731))
- **zloz:** decode versioned modelling patches strictly ([06a6c01](https://github.com/opsydyn/fold-kit-experiments/commit/06a6c01e1598d2cf2bfdec3a9bd8ba40da5d85c8))
- **zloz:** define canonical v2 model and edition documents ([bf115ad](https://github.com/opsydyn/fold-kit-experiments/commit/bf115ad20c55ea9ac8d994941fe3d51e271b324c))
- **zloz:** define DDD relationship contracts ([45604f4](https://github.com/opsydyn/fold-kit-experiments/commit/45604f43796e3352d70a9d5cb82f896a1532434b))
- **zloz:** define EventStorming workshop semantics ([458ab16](https://github.com/opsydyn/fold-kit-experiments/commit/458ab1679cff22a7788eaaf61e711e2584133e3b))
- **zloz:** define headless modelling patches and dry runs ([de81037](https://github.com/opsydyn/fold-kit-experiments/commit/de81037aa88fa8fc01b78405150822bdf901e6fa))
- **zloz:** define portable SVG export planning contract ([457c722](https://github.com/opsydyn/fold-kit-experiments/commit/457c7227dc724d779789ce55138e9bc38a286f80))
- **zloz:** define retained layout SVG export contract ([8eb9be5](https://github.com/opsydyn/fold-kit-experiments/commit/8eb9be504ae5867034555c5381b9ee5335ff8311))
- **zloz:** export reviewed PNG artwork from package and workbench ([646d8da](https://github.com/opsydyn/fold-kit-experiments/commit/646d8da6e5a6d0e8d4b775352ed52292b27939e6))
- **zloz:** fork v2 editions with pinned provenance ([03e3388](https://github.com/opsydyn/fold-kit-experiments/commit/03e3388adca0f25572b395af4db741ec9caf317f))
- **zloz:** initialize v2 models and review editions independently ([d34ff41](https://github.com/opsydyn/fold-kit-experiments/commit/d34ff41be8e755b2591b946d909894b90f7600d9))
- **zloz:** measure intrinsic group headings safely ([9f9f20f](https://github.com/opsydyn/fold-kit-experiments/commit/9f9f20f474a06788746151df5937a59bf5c0e92b))
- **zloz:** measure label bounds with stale-result protection ([b184bde](https://github.com/opsydyn/fold-kit-experiments/commit/b184bdea255264078a2c81127c34fefcb2f949b4))
- **zloz:** navigate v2 changes with explicit mode inspection ([4f48437](https://github.com/opsydyn/fold-kit-experiments/commit/4f48437784620ee1c52cb0b2e6adf165aafda799))
- **zloz:** plan explicit C4 conversion and loss consent ([e241225](https://github.com/opsydyn/fold-kit-experiments/commit/e241225d1a208668be2801b990b10b81adcfb0e9))
- **zloz:** plan workshop conversion and loss consent ([bdba109](https://github.com/opsydyn/fold-kit-experiments/commit/bdba1092b6c1f103807de4e911df7a2965c36e2c))
- **zloz:** present v2 comparisons with mode feedback and ghosts ([b01d083](https://github.com/opsydyn/fold-kit-experiments/commit/b01d083a45c6a9b82e458bead9647e4427cd40c8))
- **zloz:** preview EventStorming to DDD mappings ([349b4d1](https://github.com/opsydyn/fold-kit-experiments/commit/349b4d15a318d3018086f674f9c2c2aa9fb2ec8c))
- **zloz:** preview explicit EventStorming to C4 mappings ([56647ae](https://github.com/opsydyn/fold-kit-experiments/commit/56647ae0d9f919f513107a88dc30be6f27ee24f7))
- **zloz:** qualify v2 portable adapter boundaries ([e19efa7](https://github.com/opsydyn/fold-kit-experiments/commit/e19efa782bcd22424d62ea545fafa8770120a49c))
- **zloz:** qualify workshop SVG and shared PNG projection ([355e910](https://github.com/opsydyn/fold-kit-experiments/commit/355e9109a6811a421e10322980106064c5827b64))
- **zloz:** render retained SVG layouts with review opt-in ([a11e35a](https://github.com/opsydyn/fold-kit-experiments/commit/a11e35a9c0dcf407818f3cca1f14378b29df4958))
- **zloz:** report default glyph coverage in SVG exports ([d56bd83](https://github.com/opsydyn/fold-kit-experiments/commit/d56bd83d65855abd9550bb56a0b1a49e05270687))
- **zloz:** reserve explicit layout label bounds ([ecc2284](https://github.com/opsydyn/fold-kit-experiments/commit/ecc22846fdf3d69efc29046a183109323eb795e4))
- **zloz:** reserve group heading layout bounds ([e67a3e1](https://github.com/opsydyn/fold-kit-experiments/commit/e67a3e1f37ab9fa4d25d45543bb61693f99e39c3))
- **zloz:** stage explicit v2 connection mode documents ([a4480e2](https://github.com/opsydyn/fold-kit-experiments/commit/a4480e2c7e53e1bed5ca66ac0b42de3470b1a2f6))
- **zloz:** step through receipt changes on the chosen side ([6706d63](https://github.com/opsydyn/fold-kit-experiments/commit/6706d637743ecb35fe059c5dd8757925ede1174c))
- **zloz:** validate and embed bounded TrueType font resources ([0676483](https://github.com/opsydyn/fold-kit-experiments/commit/067648332f0c7daf3674dc1931d94d8d70e86726))
- **zloz:** validate portable C4 receipts and read-only reopening ([a0532f4](https://github.com/opsydyn/fold-kit-experiments/commit/a0532f4d4e805def4a696685df7c3123bf61d2d6))
- **zloz:** write standalone SVG with typed vector adapters ([dcc127f](https://github.com/opsydyn/fold-kit-experiments/commit/dcc127f566fb072f1db2cc2d1728b3b76e7010f7))

## [0.3.0](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.2.0...foldkit-zloz-v0.3.0) (2026-11-10)

### Features

- **zloz:** add architecture modelling, edition review and portable packets ([2e66a84](https://github.com/opsydyn/fold-kit-experiments/commit/2e66a8480cce21cca285ba97a8092f5971eeadbb))
- **zloz:** add composable edition scrubber and identity-safe seeking ([40e5a90](https://github.com/opsydyn/fold-kit-experiments/commit/40e5a9055a2e3a25c118c86309344360479ba0a1))
- **zloz:** add composable history change navigation ([b1f41a6](https://github.com/opsydyn/fold-kit-experiments/commit/b1f41a650a659ae3a4cc896d391ee23c75243414))
- **zloz:** add event-storming notes and composable process presets ([5d10abe](https://github.com/opsydyn/fold-kit-experiments/commit/5d10abe24e92bc4ef420edc15d009d844dc56f55))
- **zloz:** add opt-in edition playback with reduced-motion handling ([4ae864f](https://github.com/opsydyn/fold-kit-experiments/commit/4ae864f7944b2247434024f24bcb3a74abb67a7e))
- **zloz:** audit causal relationships through Effect CLI ([936f629](https://github.com/opsydyn/fold-kit-experiments/commit/936f62975f0c13e55314c9b288f1b9578593ca0a))
- **zloz:** compare edition relationship audit findings ([34b30e2](https://github.com/opsydyn/fold-kit-experiments/commit/34b30e295b8827776e5137859d121fbbf68b418f))
- **zloz:** compose audit comparison controls and source reveal ([a070eba](https://github.com/opsydyn/fold-kit-experiments/commit/a070ebab760fc16efbae5e0beba524e89a0aea7c))
- **zloz:** compose causal relationship controls ([f2eac50](https://github.com/opsydyn/fold-kit-experiments/commit/f2eac50edd51deb616c0ef56f6b56cb2f07714a3))
- **zloz:** compose history comparison controls ([ea3af7a](https://github.com/opsydyn/fold-kit-experiments/commit/ea3af7a6b1cc61061364fd07ff94ce2d99a8fdbc))
- **zloz:** expose composable playback controls and availability ([80390d6](https://github.com/opsydyn/fold-kit-experiments/commit/80390d68a20cb0e07e5cada6d930f48f70590896))
- **zloz:** fork editions into independent models with pinned lineage ([466f351](https://github.com/opsydyn/fold-kit-experiments/commit/466f351d69c50b568d91d758dcd5bce6adafdd08))
- **zloz:** import portable models and validate lineage through Effect CLI ([16a3571](https://github.com/opsydyn/fold-kit-experiments/commit/16a3571f387b8cc913c0d44c43cc7f7e386ada1d))
- **zloz:** insert architecture patterns as atomic graph changes ([35d1646](https://github.com/opsydyn/fold-kit-experiments/commit/35d1646e473608eefe2fe3049ec3191ba9f12e6b))
- **zloz:** type event-storming causal relationships ([6eabc9a](https://github.com/opsydyn/fold-kit-experiments/commit/6eabc9a4c54e8fc2b0468bbdc21aa863f9fb3e4e))

## [0.2.0](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.1.1...foldkit-zloz-v0.2.0) (2026-11-09)

### Features

- **zloz-cli:** add standalone Effect commands and JSON protocol ([ec58578](https://github.com/opsydyn/fold-kit-experiments/commit/ec585785e70f64ce0726919a717616576cae7e6c))
- **zloz:** add composable DDD preset renderers ([7cc5f23](https://github.com/opsydyn/fold-kit-experiments/commit/7cc5f2319036910e735cfa5399326046f1a94212))
- **zloz:** add Effect CLI, DDD renderers and edition history ([b71a349](https://github.com/opsydyn/fold-kit-experiments/commit/b71a349884267fad8fa5c9bb5f332d62a1e4f1ef))
- **zloz:** add named editions and read-only history ghosts ([3a41ea2](https://github.com/opsydyn/fold-kit-experiments/commit/3a41ea2e6992ede222f8a4fd260001d0986185dd))
- **zloz:** import editions and restore as undoable changes ([c582ef0](https://github.com/opsydyn/fold-kit-experiments/commit/c582ef03a2ea8b529349b10cd67d908db2f8053c))

## [0.1.1](https://github.com/opsydyn/fold-kit-experiments/compare/foldkit-zloz-v0.1.0...foldkit-zloz-v0.1.1) (2026-11-09)

### Bug Fixes

- **ci:** modernize actions and correct release workspace packing ([538c4ab](https://github.com/opsydyn/fold-kit-experiments/commit/538c4abe57213ebdfec8b9dc676422b3f61983a8))
- **ci:** update Node 24 actions and repair release packing ([337af66](https://github.com/opsydyn/fold-kit-experiments/commit/337af66382435266a6ce86cc9c2c60adbb6ca21f))

## 0.1.0 (unreleased)

- Add public layout parts, fill-height sizing and a native canvas focus target;
  support relocated minimaps with scoped Live input and listener cleanup.

- Add optional composable C4 node/boundary presets with scoped themes, replaceable
  semantic content and live native controls; share cylinder cap geometry with
  headless consumers.

- Add dependency-free C4/DDD node descriptors, a validated standalone factory,
  shape geometry and policy-aware undoable semantic/appearance edits. Preserve
  v1 documents and authored anchors; preset renderers remain a follow-up.

- Document explicit public body-cache composition for custom Orbit node/group
  artwork, with controls and policy-controlled sockets evaluated live.

- Add opt-in per-node body retention with live native/custom ports and fresh port
  policies, preserving frame geometry, control order and focused body inputs.

- Extend opt-in built-in node retention to pending connection creation, refreshing
  source/port feedback on changes and preserving policy/custom-renderer fallbacks.

- Index port compatibility and duplicate connections once per chooser resolution,
  and allocate each creation proposal ID once, preserving fresh policy checks.

- Add shared endpoint search projections, opt-in native node grouping, custom
  group labels and controlled search/clear/feedback primitives for both choosers.

- Add policy-aware connection creation choices and composable native fields,
  cancellation, focus-preserving reset and an opt-in creation panel.

- Add composable endpoint choosers with pure policy-aware candidates, stable
  identities, visible protection reasons and opt-in selected-edge toolbar controls.

- Add opt-in keyboard cycling through permitted point targets, first/last
  shortcuts, pure/headless actions and named feedback with atomic Undo.

- Add configurable corner/midpoint snap priority through editor preferences
  and per-port overrides, preserving captured rules, guides, bypass and Undo.

- Add opt-in permitted port snap target guides, with composable SVG rendering,
  captured settings, active feedback and alignment diagnostic controls.

- Add per-port allowed edge, corner and midpoint targets, including empty-list
  disabling, captured list copies and composable feedback.

- Add per-port anchor snapping overrides through a pure editor policy,
  with inherited fields, explicit zero values and captured drag settings
  available to custom handle renderers.

- Add independent opt-in edge-midpoint snapping for port anchor drags,
  with circular attraction, shared hysteresis/bypass and composable feedback.

- Add independent opt-in corner snapping for port anchor drags, with circular
  screen-pixel attraction, shared hysteresis/bypass and composable corner feedback.

- Add opt-in modifier-key bypass for port anchor snapping, including
  stationary key transitions, precise release and composable feedback.

- Add opt-in port anchor snap hysteresis with a screen-pixel release band
  and switch margin for competing edges.

- Add opt-in nearest-edge attraction for port anchor drags with a
  zoom-independent screen-pixel radius and composable snap feedback.

- Add opt-in composable anchor drag handles with live normalized previews,
  cancellation, keyboard nudges, policy rechecks and one-step Undo.

- Add composable port position drafts and native anchor inputs for edge
  offsets and normalized X/Y coordinates, with policy-aware Save/Cancel.

- Add composable FoldKit port inspector contexts and native control
  primitives with host-owned drafts, styling and shared protection reasons.

- Add operation-aware per-port edit policies, shared protection reasons,
  and atomic rejection of protected position batches.

- Add undoable port label edits that preserve endpoint identity and wiring,
  including explicit label clearing.

- Add atomic port add/remove events with attached-edge deletion policy,
  an inspectable removal decision and Undo.

- Add composable port rendering with target feedback and resolved
  controls for custom node and group shells.

- Add opt-in composable port labels with world anchors, configurable
  placement and a public label primitive.

- Add opt-in connection snap hysteresis for stable nearby-port targeting
  during wire creation and reconnection.

- Allow an independent reconnection drop radius while inheriting the
  connection radius by default.

- Add opt-in middle-button background panning while retaining the current
  selection and canvas tool.

- Add opt-in Space-drag panning that preserves selection and the current
  canvas tool.

- Add opt-in pointer-anchored background double-click zoom with a
  configurable multiplier.

- Add an opt-in Back to previous view control for returning from a
  camera fit or search reveal.

- Add Zoom to area with an opt-in viewport control and a composable
  drag preview.

- Add Fit selection for mixed node and edge selections, with an opt-in
  viewport button and a composable action.

- Add reveal-connection navigation for endpoint nodes and stored routes,
  with a visibility-aware connection list for host search controls.

- Add reveal-node navigation with collapsed ancestor expansion and a
  visibility-aware node list for host search controls.

- Add an optional camera to graph snapshots with backward-compatible v1
  graph-only decoding.

- Add an opt-in lazy slot for retaining the built-in node and port layer
  across eligible camera updates, including a stable culled node set.

- Add opt-in viewport culling for canvas nodes and built-in edges, with full
  graph navigation and Connections retained.

- Add per-item visibility for the canvas, minimap, Connections list, and
  navigation while preserving the authored graph.

- Add per-port connection permissions for wire creation and reconnection, with
  disabled port controls and rejection feedback.

- Add per-node and per-edge selection policies, with shared rules for marquee
  preview and release.

- Add a per-node resize policy for pointer, keyboard, and explicit dimension edits.

- Add a per-node movement policy for drag and keyboard moves, including group descendants.

- Add typed scoped themes with light and dark presets and native control
  color schemes.

- Add an opt-in CSS-pixel drop radius for connection and reconnection drags.

- Add per-edge source and target reconnection permissions shared by
  the view and reducer.

- Add a world-space overlay slot and a positioning primitive for decorative
  annotations and interactive host content.

- Add an opt-in selected-node toolbar with screen-space placement, custom
  contents, and shared duplicate and delete actions.

- Configure zoom limits and Fit view padding in the editor. Wheel, pinch,
  controls, and animated fitting share the configured range.

- Add opt-in animated Fit view with instant fitting for reduced motion and
  cancellation when the user takes control of the viewport.

- Add opt-in wheel panning with Ctrl or Command to zoom, and an off mode for
  native page scrolling. Cursor-anchored wheel zoom remains the default.

- Preview pending box-selected nodes while dragging, with a separate shell
  highlight state and the same resolver used on release.

- Add optional partial-overlap box selection for cards and collapsed groups.
  Full containment remains the default and applies to expanded group frames.

- Add a pure deletion policy shared by keyboard deletion, context actions and
  the edge toolbar. A rejection protects the full transaction, including
  descendants and incident edges.

- Add custom canvas help and status content with the existing accessible
  descriptions, polite live region, and diagnostics visibility.

- Add a custom box-selection marquee using Zloz's normalized selection bounds
  and existing gesture lifecycle.

- Add custom alignment guide SVG for dragging and resizing using the core's
  resolved endpoints and the existing alignment diagnostics.

- Add custom node and group resize readouts with Model dimensions and the
  existing measurements diagnostics and live-region behavior.

- Add Connections list composition with native selection and context buttons,
  shared keyboard shortcuts, and the existing compact disclosure.

- Add custom node and edge context panels with typed actions, native group
  dimension inputs, and focus that follows the rendered control order.

- Add selected-edge toolbar composition with typed actions, native control
  primitives, and keyboard focus that follows the rendered control order.

- Add custom edge label badges and inline editors through optional FoldKit view
  hooks and native form primitives. Both use the existing label anchor and draft.

- Add composable viewport controls and minimaps, with typed navigation actions,
  independently styled SVG content and viewport outline, and keyboard navigation.
  Default and custom designs share the same camera events and diagnostics gates.

- Add normalized custom port anchors, shared coordinate/boundary helpers and
  atomic port-position editing with validation, serialization and Undo.
- Isolate the measured visual shell from the frame coordinate plane so borders
  and padding do not shift authored anchors.

- Add pure connection-preview geometry and decorative SVG hooks, with core-owned
  valid/rejected target feedback and shared validation for hover and drop.
- Preserve logical path direction when reconnecting sources and follow authored
  path styles, canonical target anchors and collapsed-group projections.

- Add pure custom edge geometry policies shared by decoration, selection, labels
  and toolbar anchors, plus a public SVG hit-target primitive and per-edge hit width.

- Add complete node/group shell hooks and public unstyled frame, drag, port and
  resize primitives. Default chrome and custom designs share input and geometry.
- Add keyboard width resizing for native node resize controls.

- Add a pure graph/editor core with ports, validation, transactional history,
  versioned documents and revision-checked asynchronous layout publication.
- Add an optional native FoldKit HTML/SVG view with scoped browser input,
  measurement, keyboard controls and custom node content.
