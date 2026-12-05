# Typechecking against Effect UI in the Effect monorepo

A spike from 1 December 2026. Effect UI moved into the Effect monorepo as `effect/ui` that
day ([#11180](https://github.com/Effect-TS/effect/pull/11180)). This installs a snapshot of
it in a worktree, rewrites the imports, and records what fails to typecheck. Nothing was
fixed, and nothing on `main` changed.

**Finding: no source file failed on an upstream API change. Thirteen errors remain, with two
causes, and both are ours. The apps cannot move before the published packages do.**

## What was installed

- `effect`, `@effect/platform-browser`, `@effect/platform-bun`, `@effect/platform-node`,
  `@effect/vitest` and `@effect/ui-devtools` from
  `https://pkg.pr.new/Effect-TS/effect/<package>@ef7b55e`. The snapshot installs. It is
  `effect` `4.1.7` with the `./ui` exports.
- `@effect/ui` and `@effect/ui-kit` were removed from the catalog and from 17 manifests.
- A regular expression rewrote 769 occurrences of `@effect/ui…` to `effect/ui…` in 555
  files. `@effect/ui-kit` became `effect/ui/kit`.

`pkg.pr.new` did not serve the newest commit on the day, `0927cc2`. It serves `ef7b55e` and
`855acf5`.

## Survey 1: the apps on the published packages

The apps install Viz, Złóż, effect-three and the renderer from npm. Those archives were
built against `@effect/ui`, and Bun still installs it as their peer.

Of 43 typecheck tasks, 32 passed, 9 failed and 2 were skipped. Every workspace package
passed. The failures were all in consumers of a published package:

| Project              | Errors |
| -------------------- | -----: |
| zloz-demo            |    124 |
| effect-three-samples |    103 |
| promo                |     59 |
| zloz-team            |     39 |
| three-promo          |     18 |
| dataset-explorer     |      7 |
| zloz-promo           |      3 |
| foldkit-dash         |      3 |
| tech-radar           |      1 |

Nearly all are `TS2345`: a view built with `effect/ui` passed to a package typed with
`@effect/ui`. The two are separate copies of the same types, and TypeScript does not treat
them as one.

So a consumer cannot migrate ahead of the packages it installs. The packages have to be
published on `effect/ui` first, or the apps have to build against the workspace while the
migration is in flight.

## Survey 2: the apps on the workspace packages

The `published` catalog was pointed at `workspace:*`, so the apps use the rewritten
packages. The first run left 6 projects failing, but most of those errors were the probe's
own: moon's typecheck tasks do not build Viz or the Złóż packages, since the apps normally
take them from npm. With the five packages built, 13 errors remain in two projects.

### Promo: four errors, catalog keys

`TS2551` in `apps/promo/src/lib/dataset-project.ts`, `apps/promo/src/lib/example-project.ts`
and `apps/promo/test/dataset-playground.test.ts`. They read `catalog['@effect/ui']` to write
the dependencies of a downloadable project. The rewrite turned the key into
`catalog['effect/ui']`, which is not a package.

These are not imports, and a search and replace gets them wrong. The same holds for:

- `packages/astro-effect-ui/tools/stage-package.ts`, which writes the renderer's peer;
- the README tests that assert an install command;
- `apps/zloz-team/test/viz-package.test.ts`;
- the three package skills, whose examples `tools/check-skills.ts` pins to the catalog.

Each needs a decision about what a consumer now installs, which is `effect` alone.

### Złóż Demo: nine errors, bundled declarations

`TS2345` and one `TS2379`, in the review packet, the packet reader and the group workbench.
All sit on calls into `@opsydyn/foldkit-zloz-mermaid/effect-ui`, or follow from one.

The cause is in the package's build. Its `dist/effect-ui.d.mts` went from 5 KB to more than
12,000 lines, because tsdown copied the whole of Effect UI's types into it. The app's
`Html.H` and the package's inlined copy are then different types. `foldkit-phosphor` does
the same.

Two things kept `@effect/ui` external before, and neither covers `effect/ui`:

- `foldkit-zloz-mermaid` lists `neverBundle: [/^@effect\/ui(?:\/|$)/]` in its tsdown config.
- `foldkit-phosphor` had `@effect/ui` as a peer dependency.

Neither package declares `effect` as a dependency or a peer, so tsdown treats `effect/ui` as
theirs to bundle. `foldkit-zloz` does peer on `effect`, and its declarations import from
`effect/ui` as they should. Only the declarations grew: the Mermaid adapter's JavaScript is
the same size, since its views take `h` as an argument.

This would not fail in the package's own typecheck. It would ship, and fail in the consumer.
A check that a built declaration file does not define Effect UI's types would catch it.

## The SVG namespace patch

The patch on `@effect/ui` covers 12 files. With its paths moved from `dist/X` and `src/X` to
`dist/ui/X` and `src/ui/X`, a dry run against the snapshot finds all 12 and applies with
offsets, except one hunk in `dist/ui/internal/kernel.js`. That hunk has to be redone by
hand. The fault it patches is therefore still present upstream.

## What this does not show

- Typecheck only. No test, build or browser run was made on the snapshot.
- The strict lint of the effect-three packages was not run.
- Whether an Astro app and a component library load one copy of `effect` under SSR. That is
  the next roadmap item, and survey 1 shows what two copies look like to the type checker.
- `ef7b55e` is not the head of the Effect repository.

## What the migration needs, in order

1. Give every package that imports `effect/ui` an `effect` peer, and keep `effect` out of
   its bundle. Add the declaration check above.
2. Settle what the catalog-key sites should write, and the renderer's staged peer.
3. Redo the one failed hunk of the SVG patch against `effect`.
4. Publish the packages on `effect/ui` before any app moves, on a release line of their own.

## 2 December: the same worktree on Effect 4.2.0

Effect `4.2.0` was released the next day with `effect/ui` in it. The worktree's pins were
moved from the `ef7b55e` snapshot to `4.2.0` and the surveys repeated.

- It installs. The typecheck leaves the same 13 errors, with the same two causes. The 43
  commits to the UI between the snapshot and the tag broke no source file here.
- The tag includes an upstream fix for the SVG namespace fault,
  [#11257](https://github.com/Effect-TS/effect/pull/11257). With no patch applied,
  `apps/web/e2e/svg-namespace.spec.ts` passed its three cases in Chromium. Firefox and
  WebKit could not be installed in this environment.

So step 3 above falls away if the other two engines agree: the patch is deleted, not
ported. The migration pins `4.2.0` exactly and no longer needs a snapshot.

One caution for whoever repeats this. Run the typecheck after the linked packages are
built, not beside their builds. A Viz build clears its `dist` first, and two projects
reported unresolved Viz modules in a run that raced it. They passed when run alone.

## 4 December: Effect `main` after `4.2.0`

Effect `main` at `fcf6af9`, 71 commits after `4.2.0`, from `pkg.pr.new`, after the stable
releases on `4.2.0`. It includes `onPropsChange`
([#11499](https://github.com/Effect-TS/effect/pull/11499)), the rename of shared-state
owners to providers ([#11495](https://github.com/Effect-TS/effect/pull/11495)) and
`withProviders` merging into `Component.provide`
([#11492](https://github.com/Effect-TS/effect/pull/11492)). The snapshot still calls
itself `4.2.0`, so the published packages' peer accepts it. The spike's commits are
`f3e59dcb` and `42fa938b` on the development branch, reverted before merge.

- **One source change.** Teams reads two shared atoms with `reads: { …: { owner } }`;
  the field is now `provider`. Three lines in `apps/zloz-team/src/editor/main.ts` and
  `apps/zloz-team/src/board-settings/main.ts`. With it every project typechecks.
- **Lint passes.** 38 of 42 test tasks and all 18 integration tasks pass. Two of the
  failures compare the catalog's `effect` entry with a version and fail on a URL by
  design. The Teams server tests timed out under the parallel run and pass alone. The
  Teams LikeC4 import test failed one run in four on the snapshot and three in four on
  `4.2.0` in this container, so it is a flake of its own, not this change.

`main` waits for the release: both release trains require an exact `4.2.x` in the
catalog, so a snapshot would block every publish, and `provider` does not compile
against `4.2.0`.
