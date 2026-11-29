# Effect UI roadmap

Last assessed 29 November 2026.

The release baseline and qualification candidate are recorded separately below.

Track upstream Effect UI changes that affect Złóż and the shared Astro, Viz and Three packages. Use the [product roadmap](docs/roadmap.md) for product sequencing and the [migration assessment](https://github.com/opsydyn/fold-kit-experiments/blob/a7971c09f1a4ee245481b6371981e6e9613a38e5/docs/assessments/2026-11-26-effect-ui-1.0-migration.md) for cutover and publishing evidence.

## Release baseline

- The maintained monorepo has moved to Effect UI. The assessed main commit pins UI, Kit and DevTools to `77dcd92`, with Effect and its companion packages at `4.1.6`. Maintained apps consume published Opsydyn `1.0.0-next.1` artifacts through the Bun catalog. The standalone Astro renderer owns Astro integration and declares Effect UI as a peer. [Assessed catalog](https://github.com/opsydyn/fold-kit-experiments/blob/a7971c09f1a4ee245481b6371981e6e9613a38e5/package.json)
- The qualification worktree uses `1b89db4` for UI, Kit and DevTools. The tarballs remain compatible with Effect `4.1.6` by declared peer range. Evaluate Effect `4.1.7` as a separate dependency change. [Candidate commit](https://github.com/Effect-TS/ui/commit/1b89db4f3f99ea4996fc6b5065a0c3a25c728fad) · [Effect 4.1.7](https://github.com/Effect-TS/effect/releases/tag/effect%404.1.7)

## Next `next` release

Qualify one commit-pinned set of UI, Kit and DevTools packages in a worktree. Start with Astro and the existing Questmancer inspector, then exercise one Teams save. Keep the list benchmark independent of the snapshot upgrade.

- [ ] **Preserve Astro/Viz hydration.** Carry the SVG namespace fix forward until the packed Astro consumer regression passes on an unpatched candidate. Verify dynamically added SVG `title` and `desc`, retained server-rendered nodes, and keyboard-driven chart updates in Chromium, Firefox and WebKit. Exercise deferred first interaction, island teardown and slot adoption through the published renderer contract. [SVG patch evidence](https://github.com/opsydyn/fold-kit-experiments/blob/a7971c09f1a4ee245481b6371981e6e9613a38e5/docs/assessments/2026-11-26-effect-ui-1.0-migration.md#L667-L690) · [Astro slots ADR](https://github.com/opsydyn/fold-kit-experiments/blob/a7971c09f1a4ee245481b6371981e6e9613a38e5/docs/adr/0132-fill-effect-ui-slots-from-astro.md)
- [ ] **Qualify DevTools lifecycle and recording filters.** Use the exposed recording filters. The current local pilot probes for `DevTools.attach`; the `1b89db4` browser package still includes that hook. Verify any replacement integration starts before Astro hydration and closes with its owning scope. Keep the existing localhost development restriction. Verify field-level reconnect diffs in Questmancer and use a Teams drag burst to check that a deliberate edit stays in the history buffer. Excluded entries can still reach a configured DevTools server. [Recording filters #594](https://github.com/Effect-TS/ui/pull/594) · [Questmancer pilot](https://github.com/opsydyn/fold-kit-experiments/blob/a7971c09f1a4ee245481b6371981e6e9613a38e5/apps/zloz-team/src/questmancer/table-app.ts#L6-L17)
- [ ] **Trace one Teams assessment save.** Verify one trace ID and correct parent spans from the browser Command through the Worker write and confirmed refresh. The current save path uses browser `fetch`, so inspect actual `traceparent` propagation. Verify an unrelated action starts a separate trace. [Command tracing #599](https://github.com/Effect-TS/ui/pull/599) · [Teams save path](https://github.com/opsydyn/fold-kit-experiments/blob/a7971c09f1a4ee245481b6371981e6e9613a38e5/apps/zloz-team/src/editor/assessment.ts#L200-L230)
- [ ] **Qualify the release train.** Run clean CI and the packed Astro, Viz, Three and Złóż consumer checks. Record the exact upstream snapshot and product commit alongside the CI and browser results. Once publication is approved, use the existing train and verify registry readback, frozen app installs and the affected staging flows. [Publishing procedure](https://github.com/opsydyn/fold-kit-experiments/blob/a7971c09f1a4ee245481b6371981e6e9613a38e5/docs/assessments/2026-11-26-effect-ui-1.0-migration.md#L89-L125)

### 29 November qualification

- On `1b89db4`, full workspace typecheck, lint and formatting passed. The three Złóż Demo textarea views use the new builder with `.value()` and no children.
- The existing SVG namespace patch was rebased. Six Promo browser checks across Chromium, Firefox and WebKit passed for Bars and Dataset Explorer. All 35 Astro renderer tests passed, as did the packed Astro 5, 6 and 7 checks for SSR, deferred markup, runtime modules and slots.
- The release-blocking tests passed. Złóż Web passed four browser cases and Złóż Demo passed 56 release browser cases, with four Chromium-only pinch cases skipped in other engines. The Złóż Demo unit suite passed 212 tests. Full clean CI for the snapshot remains open.
- The local four-seat Questmancer test passed with DevTools enabled. It asserted the reveal title diff and the connection tag changing from `Reconnecting` to `Live`, with catch-up and reconnect in the existing documents. The Teams canvas drag-buffer check remains open.
- A browser probe on the authenticated Teams assessment fixture observed the save succeed. The outgoing POST had no `traceparent` header. A follow-up needs explicit propagation from the browser Command and span parenting across the Worker boundary before the end-to-end trace can be accepted.

## Independent experiments

- [ ] **Web list virtualization.** Compare a single node explorer list with UI Kit `VirtualList` on the 1,000-node flat and nested fixtures. Record mounted row count and scroll responsiveness. Check keyboard focus, selection, and reveal by node ID across scrolling and filtering. Treat graph-canvas performance as a separate benchmark. The existing Teams Find panel caps results at 20. An isolated 1,000-row SSR comparison rendered 20 rows in both variants, and Kit exposed the full set size of 1,000. The product case is reaching matches beyond the cap while keeping the mounted row count bounded. In an isolated Chromium probe the flat list reached item 950 with 18 mounted rows, retained the focused row during the scroll, and selected a filtered result with the keyboard. The nested-list probe reached item 950 but did not establish the expected Tab focus after filtering. Verify keyboard order in the actual panel before adoption. [Shared Virtualizer #596](https://github.com/Effect-TS/ui/pull/596) · [Złóż fixtures](https://github.com/opsydyn/fold-kit-experiments/blob/a7971c09f1a4ee245481b6371981e6e9613a38e5/docs/assessments/2026-11-26-effect-ui-1.0-migration.md#L630-L640)
- [ ] **Native architecture explorer.** Consider a read-only list-to-detail prototype with a shared domain and host-specific views. Use `TestDevice` and Node kit tests for deterministic coverage. On real devices, verify cold-start deep links, Android Back, retained screen state, and VoiceOver and TalkBack focus. Router transitions and swipe-back were open gaps at assessment. [TestDevice #600](https://github.com/Effect-TS/ui/pull/600) · [Node testing #602](https://github.com/Effect-TS/ui/pull/602) · [Native routing #603](https://github.com/Effect-TS/ui/pull/603)

## Upstream watchlist

These statuses describe the 29 November assessment.

- **Custom elements during hydration.** Open PR #610 would preserve custom-element-owned attributes and children during adoption. Revisit if a shipped island uses custom elements. Keep the SVG namespace regression as its own check. [UI #610](https://github.com/Effect-TS/ui/pull/610)
- **Routing and query ergonomics.** Track data-ready navigation, placeholder query data, stream persistence, lazy prefetch, stronger test primitives and typed browser events. Reassess against an actual Teams route or query once the relevant API lands. [Discussion #604](https://github.com/Effect-TS/ui/discussions/604) · [Discussion #605](https://github.com/Effect-TS/ui/discussions/605)
- **Local EventLog replay.** Open PR #11076 proposes rebuilding an empty projection from a persistent local journal. Revisit for a concrete offline recovery use case and verify rebuild parity, idempotency and schema evolution against Złóż's existing canonical delta replay. Collaborative Undo and Redo retain their own domain semantics. [Effect #11076](https://github.com/Effect-TS/effect/pull/11076) · [Złóż delta replay test](https://github.com/opsydyn/fold-kit-experiments/blob/a7971c09f1a4ee245481b6371981e6e9613a38e5/apps/zloz-team/test/runtime.test.ts#L4127)
- **Service-driven toasts.** Merged PR #611 adds `Toaster` and a provider-scoped relay. Revisit when a Teams service needs transient feedback and keep persistent connection and save status in the existing UI state. [UI #611](https://github.com/Effect-TS/ui/pull/611)
- **Distribution and repository changes.** Verify upstream package availability, peer ranges, supported snapshot source and issue-reporting venue before changing pins or consumer instructions. [Effect UI repository](https://github.com/Effect-TS/ui) · [Public preview](https://ui.effect.website/)

## Keeping this current

When an item changes, record the date, upstream PR or release, exact tested version, affected Złóż surface and verification result. Check off release work when its acceptance evidence is linked. Record publication and deployment receipts in the migration assessment or corresponding release notes, with a link from here.
