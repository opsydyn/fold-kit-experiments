# fold-kit-experiments

A monorepo for [Effect UI](https://ui.effect.website/) applications and
packages. It includes an Astro renderer, D3-quality chart primitives,
declarative Three.js scenes, and ZLOZ graph and system modelling.

See the [Effect UI migration guide](docs/assessments/2026-11-26-effect-ui-1.0-migration.md)
for upgrade instructions and coordinated release-candidate verification.

## Packages

The npm links below point to released versions. The package descriptions reflect this branch. The four effect-three packages are released together at one version. ZLOZ's four public packages and two private workspaces are listed separately below.

| Package                                                           | npm                                                                                                                               | Description                                                                                    |
| :---------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------- |
| [`@opsydyn/astro-effect-ui`](packages/astro-effect-ui/)           | [![npm](https://img.shields.io/npm/v/@opsydyn/astro-effect-ui/next)](https://www.npmjs.com/package/@opsydyn/astro-effect-ui)      | The Astro renderer for Effect UI components. Start here                                        |
| [`@opsydyn/astro-foldkit`](packages/astro-foldkit/)               | [![npm](https://img.shields.io/npm/v/@opsydyn/astro-foldkit)](https://www.npmjs.com/package/@opsydyn/astro-foldkit)               | The renderer's earlier name. Forwards to `astro-effect-ui` so existing installs keep working   |
| [`@opsydyn/foldkit-viz`](packages/foldkit-viz/)                   | [![npm](https://img.shields.io/npm/v/@opsydyn/foldkit-viz)](https://www.npmjs.com/package/@opsydyn/foldkit-viz)                   | D3-quality visualisation primitives with optional Effect UI rendering                          |
| [`@opsydyn/effect-three`](packages/effect-three/)                 | [![npm](https://img.shields.io/npm/v/@opsydyn/effect-three)](https://www.npmjs.com/package/@opsydyn/effect-three)                 | Effect-native declarative Three.js: keyed scene updates, scoped GPU resources, headless kernel |
| [`@opsydyn/effect-three-foldkit`](packages/effect-three-foldkit/) | [![npm](https://img.shields.io/npm/v/@opsydyn/effect-three-foldkit)](https://www.npmjs.com/package/@opsydyn/effect-three-foldkit) | Effect UI adapter for effect-three with typed scene events, WebGL2 or WebGPU, and WebXR        |
| [`@opsydyn/effect-three-rapier`](packages/effect-three-rapier/)   | [![npm](https://img.shields.io/npm/v/@opsydyn/effect-three-rapier)](https://www.npmjs.com/package/@opsydyn/effect-three-rapier)   | Rapier physics for effect-three: bodies, colliders, joints and motors described as data        |
| [`@opsydyn/effect-three-troika`](packages/effect-three-troika/)   | [![npm](https://img.shields.io/npm/v/@opsydyn/effect-three-troika)](https://www.npmjs.com/package/@opsydyn/effect-three-troika)   | troika distance-field labels for effect-three: crisp text at any size, described as data       |

## ZLOZ

[Interaction performance and experience roadmap](ZLOZ-ROADMAP.md)

**Compose systems. Connect ideas.**

Use ZLOZ to map system boundaries, connect people and services, and share
architecture diagrams. Explore a model in the workbench or edit a board
together in ZLOZ Teams.

- **Explore:** [ZLOZ promo](https://opsydyn.github.io/fold-kit-experiments/zloz/)
  and [ZLOZ workbench](https://zloz.opsydyn.xyz/).
- **Try locally:** `bun run dev:zloz-promo` (4329) and
  `bun run dev:zloz-demo` (4327). The promo includes a native Effect UI Compose
  example with selection, connection creation and Undo/Redo; the workbench adds
  C4, groups, layouts, policy controls and Mermaid review in a persistent canvas.
  The `/groups/` workbench demonstrates the distinct v3 group-port/model/history
  APIs; its compatibility panel lists adapter and interaction limits.
- **Read:** [API/type contracts](https://opsydyn.github.io/fold-kit-experiments/zloz/api/),
  [workbench guide](apps/zloz-demo/README.md),
  [promo guide](apps/zloz-promo/README.md) and [workbench hosting](infra/zloz/README.md).
- **Teams:** The private [Teams workspace](apps/zloz-team/README.md) provides shared
  editing, team roles and checkpoint recovery. The [Teams server](apps/zloz-server/README.md)
  owns authentication and authoritative diagram operations. Start locally with
  `bun run dev:zloz-team` after following the workspace setup.

The package family is `@opsydyn/foldkit-zloz*`. Preferred public types and views use
`Zloz*` and `zloz*`; deprecated aliases preserve existing code.
The four public ZLOZ packages are published on npm as a linked version family.
The Effect CLI and Alchemy adapter remain **private workspace packages**.
Website deployment and npm package publication are separate workflows.
See [naming and compatibility](docs/zloz-migration.md) for retained saved-data and integration contracts.

| Package                                                           | Responsibility                                                                                            |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| [`@opsydyn/foldkit-zloz`](packages/foldkit-zloz/)                 | Pure graph/editor/geometry contracts, C4/DDD semantics, and optional native views through `/effect-ui`    |
| [`@opsydyn/foldkit-zloz-elk`](packages/foldkit-zloz-elk/)         | Optional ELK layout adapter                                                                               |
| [`@opsydyn/foldkit-zloz-force`](packages/foldkit-zloz-force/)     | Optional force layout and card-avoiding routing using Foldkit Viz                                         |
| [`@opsydyn/foldkit-zloz-mermaid`](packages/foldkit-zloz-mermaid/) | Pure Mermaid projections, portable review packets and conversion-loss reporting                           |
| [`@opsydyn/foldkit-zloz-cli`](packages/foldkit-zloz-cli/)         | Private Effect CLI: model validation, causal audits, review packets, Mermaid bundles and JSON diagnostics |
| [`@opsydyn/foldkit-zloz-alchemy`](packages/foldkit-zloz-alchemy/) | Private Domain inspection, portable projection and the Teams collaboration adapter                        |

Canonical JSON preserves the editable model. Mermaid is a projection with explicit
losses; general Mermaid import remains separate work. See the
[release preparation guide](docs/releases/foldkit-zloz.md) for packed-consumer checks.
The name comes from Polish **Złóż**: fold, assemble, put together; use **ZLOZ** externally.

## effect-three

effect-three describes a Three.js scene as plain data derived from your Model. Keyed
updates keep every object in place, Effect owns every lifetime (renderers, GPU
resources, frame loops, listeners), and pointer input comes back as typed
scene messages. Animation runs in the frame loop and never reaches `update`.

- **Try it:** the [effect-three promo site](https://opsydyn.github.io/fold-kit-experiments/three/), the [tech radar](https://techradar.opsydyn.xyz/), or `/effect-three` in the demo app (the sculpture sample has its own history slider).
- **Read it:** the package READMEs ([core](packages/effect-three/README.md), [Effect UI adapter](packages/effect-three-foldkit/README.md), [Rapier](packages/effect-three-rapier/README.md), [troika](packages/effect-three-troika/README.md)), and the [plan, decisions and benchmarks](docs/effect-three/).
- **Samples:** [`packages/effect-three-samples`](packages/effect-three-samples/) is shared by the demo app and the promo site.

The four effect-three packages run a stricter, package-local lint policy (every
`@opsydyn/oxlint-effect` rule, TypeScript 7, no disables) and have their own
browser and visual tests (`bun run --filter @opsydyn/effect-three-foldkit test:e2e`).

## Agent Skills

Three independent consumer skills are maintained alongside the packages:

- [astro-foldkit](skills/astro-foldkit/SKILL.md): Astro islands, typed props,
  server-rendered pages, hydration and lifecycle boundaries.
- [foldkit-viz](skills/foldkit-viz/SKILL.md): pure geometry, the declarative plot
  grammar and its JSON Schema, column and Arrow data, optional Effect UI rendering,
  chart interaction and accessibility; no Astro dependency.
- [effect-three](skills/effect-three/SKILL.md): 3D scenes derived from the Model,
  the Effect UI adapter, Rapier physics and troika labels, Model-owned cameras and XR,
  WebGL or WebGPU, and headless tests; no Astro dependency.

One skill is for this repository's own app:

- [tech-radar](skills/tech-radar/SKILL.md): adding and moving entries on the tech radar,
  editions, keeping its test fixture in step, previews and deploys.

In Claude Code, this repository is a plugin marketplace: the package skills install as
one plugin, wherever you build with the packages.

```sh
/plugin marketplace add opsydyn/fold-kit-experiments
/plugin install foldkit-packages@opsydyn
```

`tech-radar@opsydyn` is the tech radar's skill, for working in this repository. Other
agents can copy a skill's folder: each is self-contained (`agents/openai.yaml` is Codex's
metadata).

Install any complete skill folder through your agent host's skill installer,
preserving its `SKILL.md`, `agents`, `references` and `assets`. They are not
installed by the npm packages and do not require each other. Each includes a
standalone pinned example; see the [qualification notes](docs/examples/package-skills.md)
for checks and limitations.

## Structure

```text
fold-kit-experiments/
├── apps/
│   ├── web/                   — Astro examples, visualisation workbenches and Storybook
│   ├── promo/                 — FoldKit Viz promo site
│   ├── three-promo/           — effect-three promo site and live 3D examples
│   ├── zloz-promo/            — Zloz promo and native Compose example
│   ├── zloz-demo/             — standalone Zloz architecture workbench
│   ├── zloz-team/             — private multiplayer workspace and its staging stack
│   ├── zloz-server/           — private Teams Worker for auth, roles and shared diagrams
│   ├── tech-radar/            — tech radar site and 3D radar
│   ├── polars-summary/        — Bun server for Polars aggregation
│   └── docs/                  — Starlight site for repository documentation
├── infra/
│   ├── tech-radar/            — Cloudflare deployment for the tech radar
│   └── zloz/                  — Cloudflare deployment for the standalone Zloz workbench
└── packages/
    ├── astro-effect-ui/       — Standalone Astro Effect UI renderer
    ├── astro-foldkit/         — Astro integration package forwarding to astro-effect-ui
    ├── foldkit-viz/           — visualisation primitives and Effect UI views
    ├── foldkit-viz-py/        — Python and Jupyter widget for Viz plots
    ├── foldkit-dash/          — private Markdown and Viz dashboard builder
    ├── dataset-explorer/      — private shared KeyedQuery example
    ├── foldkit-phosphor/      — private Effect UI Phosphor renderer and SVG compiler
    ├── foldkit-zloz/          — Zloz graph and editor core with optional Effect UI views
    ├── foldkit-zloz-elk/      — optional ELK layout adapter
    ├── foldkit-zloz-force/    — optional force layout and routing adapter
    ├── foldkit-zloz-mermaid/  — Mermaid projection and conversion-loss reporting
    ├── foldkit-zloz-cli/      — private Effect CLI and portable JSON contracts
    ├── foldkit-zloz-alchemy/  — private Domain inspection, projection and Teams collaboration
    ├── effect-three/          — Effect-native declarative Three.js core
    ├── effect-three-foldkit/  — Effect UI adapter for effect-three
    ├── effect-three-rapier/   — Rapier physics for effect-three
    ├── effect-three-troika/   — Troika labels for effect-three
    └── effect-three-samples/  — private 3D samples shared by the demo and promo sites
```

## Prerequisites

- [Bun](https://bun.sh) ≥ 1.4
- Node ≥ 22.22 (Astro 7.4's minimum; also used by Vite and integration tests)

## Getting started

```sh
bun install
bun dev          # demo app at http://localhost:4321
bun run dev:promo # promo site at http://localhost:4322
bun run dev:zloz-promo # Zloz promo at http://localhost:4329
bun run dev:zloz-demo # Zloz workbench at http://localhost:4327
bun run dev:three-promo # effect-three promo site at http://localhost:4323
bun run dev:tech-radar # tech radar at http://localhost:4326
bun run dev:docs # docs site at http://localhost:4327
bun storybook    # chart storybook at http://localhost:6006
```

The demo's `/greeting` route renders on request and `/greeting-static`
prerenders at build time. The chart routes hydrate Effect UI components
through the standalone Astro renderer.

The workspace targets Effect `4.2.3`, which includes Effect UI as `effect/ui`, and
Astro `7.5.1`. See [Dependencies](#dependencies) for the shared catalog.

## Reference Workflows

- `/comparison`: add, remove and reorder up to four scatter/histogram panels.
  Stable IDs preserve child state; a parent-owned selection links every matching
  point without replacing each chart's local inspection. Also available as
  `Charts/Comparison` in Storybook and `/examples/comparison/` in the promo.
- `/dataset-explorer`: app-owned KeyedQuery caches, retained data during refresh,
  and stale-response handling. The promo hosts the same private shared app at
  `/examples/datasets/`.
- `/request-diagnostics`: interruptible HTTP work and route-exit cancellation;
  Query stale-response handling does not replace request interruption.
- `/effect-three`: seven effect-three samples. The reconciliation playground
  reports every update's operations and live GPU resources; the sculpture rewinds
  through its history slider; shared resources shows reference-counted
  geometry and materials, and releasing a scene's WebGL context on unmount; the 3D bar
  chart places bars with foldkit-viz scales and eases them as the data changes; the
  studio drags pieces in five material kinds under point, spot and hemisphere lights with
  soft shadows; the city draws 10,000 buildings in one instanced mesh, on demand; the workshop loads a
  glTF robot and a texture through Commands and plays its clips.

To inspect the Three editor, sculpture, or room in a local dev session, start
`bun run dev:effect-ui-tools` and run the promo with
`PUBLIC_EFFECT_UI_DEVTOOLS=1 bun run dev:three-promo`. The inspector links to a
loopback MCP endpoint. Use `scene_runtimes` to find the session ID and
`scene_describe` to inspect a live editor scene.

Promo examples include maintained source and standalone project exports.
Comparison exports capture panel kinds, IDs, order, linking and the next ID
counter, not transient measurements or inspection. See the
[qualification record](docs/superpowers/specs/2026-10-08-keyed-chart-comparison-qualification.md)
for automated coverage and outstanding browser acceptance.

## Dependencies

Versions used by more than one workspace are declared once, in the root `package.json`:
`workspaces.catalog` for everything shared, and `workspaces.catalogs.strict` for the
TypeScript 7 and oxlint versions only the effect-three packages use. Private workspaces
refer to them as `"catalog:"` or `"catalog:strict"`; to upgrade a shared dependency,
change the catalog and run `bun install`.

The packages published to npm (`astro-foldkit`, `foldkit-viz` and the four effect-three
and ZLOZ packages) keep literal versions, because CI publishes with `npm publish`, which does not
resolve `catalog:`.
`bun run check` runs `tools/check-catalog.ts`, which fails if a shared dependency is
declared outside the catalog or a published package's version drifts from it.

## Commands

| Command                      | Action                                                |
| :--------------------------- | :---------------------------------------------------- |
| `bun dev`                    | Start the demo app at `localhost:4321`                |
| `bun storybook`              | Start Storybook at `localhost:6006`                   |
| `bun build`                  | Build the packages, demo app and both promo sites     |
| `bun run dev:promo`          | Start the promo site at `localhost:4322`              |
| `bun run dev:three-promo`    | Start the effect-three promo site at `localhost:4323` |
| `bun run dev:tech-radar`     | Start the tech radar at `localhost:4326`              |
| `bun run dev:docs`           | Start the docs site at `localhost:4327`               |
| `bun run dev:polars-summary` | Start the Polars summary server at `localhost:4330`   |
| `bun run dev:zloz-team`      | Start the local Teams workspace at `localhost:4331`   |
| `bun run test`               | Run workspace tests, then package integrations        |
| `bun typecheck`              | Typecheck all workspaces                              |
| `bun run check`              | oxlint + oxfmt format check                           |
| `bun run ci:check`           | The CI `check`, cached (see below)                    |
| `bun run ci:clean`           | The CI `check` as main runs it, from scratch          |
| `bun run hooks:install`      | Install the pre-commit and pre-push hooks             |

### CI and local checks

[moon](https://moonrepo.dev) runs every check, in CI and locally. Each workspace
package is a moon project whose tasks are its package scripts without the
dependency builds they start with: moon builds those dependencies first, once,
from the workspace graph, and caches every task by the hash of its inputs: its
own project's files, and those of every workspace package the project can reach.
A run repeats only what a change can affect, and restores cached builds into
`dist/`.

| Command                      | Runs                                                                    |
| :--------------------------- | :---------------------------------------------------------------------- |
| `bun run ci:check`           | The CI `check`: lint, typecheck, test, build, API reports, size budgets |
| `bun run ci:clean`           | `ci:check` in a fresh checkout of HEAD from an empty cache, as in CI    |
| `bun moon run web:typecheck` | One task and what it depends on                                         |
| `bun moon run :test`         | One task in every project                                               |

`ci:check` runs in two phases. Everything runs in parallel first; then the tests
that rebuild or pack packages themselves (each package's `integration` task, its
`test:integration` or `test:package` script) run one at a time, so they never
replace a `dist/` another task is reading. With nothing changed it takes seconds;
from an empty cache, about three minutes.

CI runs the same tasks as three jobs beside each other, `tasks`, `teams` and
`integration`, and the required `check` passes when all three have. A push to
`main` runs every task from an empty cache and saves it; a pull request runs
the projects it affects and restores `main`'s cache for the rest
([ADR 0133](docs/adr/0133-scope-a-pull-request-to-the-projects-it-affects.md),
[ADR 0134](docs/adr/0134-run-the-check-in-three-jobs-with-mains-cache.md)).

`bun run hooks:install` installs two hooks, once per clone:

- **pre-commit**: formats and lints the staged files, in seconds.
- **pre-push**: `ci:check` on exactly HEAD. When your checkout matches HEAD it
  runs there, cached, so only what your commits affect runs again. With
  uncommitted or untracked files it checks a fresh checkout from an empty cache
  instead, which takes a few minutes, so nothing outside the commit can hide a
  failure CI would see.

Skip either with `--no-verify`. The hooks apply to every worktree of the clone,
and do nothing in a checkout without `moon.yml`. Both warn when your Bun or
Node.js differs from CI's.

`tools/ci-parity.test.ts` keeps all of this in step: each CI job runs its
`ci:<job>` script; each moon task equals its package script; moon builds what a
script built first; and moon ignores every path `.gitignore` does. Package
scripts keep their dependency builds, so `bun run --filter <package> <script>`
and the deploy workflows work without moon.

See the [test index](tools/testing/README.md) for individual suites, browser journeys and mutation testing.
Use `bun run test` at the root: bare `bun test` bypasses the workspace script
and can traverse vendored reference repositories. To work within a single
workspace, pass `--filter`:

```sh
bun run --filter @opsydyn/astro-foldkit test
bun run --filter @opsydyn/foldkit-viz docs   # build TypeDoc API reference
bun run --filter @opsydyn/web dev
```

## Mutant field guide

[![Cthulhu, the winged mutant with curling tentacles](docs/assets/cthulhu-mutant.svg)](https://opsydyn-web.opsydyn.workers.dev/mutant-field-guide/088431c5ccfa86175c2fdbce)

Cthulhu replaced a scatter plot’s paint effect with `Effect.never`. The test suite let him get away with it once.
[Explore the live mutant field guide](https://opsydyn-web.opsydyn.workers.dev/mutant-field-guide) to see what caught him.

## Published docs

- **[Viz examples](https://opsydyn.github.io/fold-kit-experiments/viz/)** — chart examples, maintained source and standalone downloads
- **[effect-three](https://opsydyn.github.io/fold-kit-experiments/three/)** — live 3D examples, their source and a guide
- **[Charts](https://opsydyn-web.opsydyn.workers.dev/charts)** — live demo app (Cloudflare Workers)
- **[Tech radar](https://techradar.opsydyn.xyz/)** — the 3D tech radar and its full pages, from markdown (Cloudflare Workers)
- **[Dashboard demo](https://opsydyn.github.io/fold-kit-experiments/dash/)** — a foldkit-dash site of weekly sales: click, compare, brush a period (GitHub Pages)
- **[Docs](https://opsydyn.github.io/fold-kit-experiments/docs/)** — decisions, spikes, releases and working notes, from `docs/` (GitHub Pages)
- **[Storybook](https://opsydyn.github.io/fold-kit-experiments/)** — interactive chart explorer (GitHub Pages)
- **[API reference](https://opsydyn.github.io/fold-kit-experiments/api/)** — foldkit-viz TypeDoc (GitHub Pages)

## Contributing

See the individual package READMEs for usage and changelog:

- [`packages/astro-foldkit/`](packages/astro-foldkit/) — integration source and tests
- [`packages/foldkit-viz/`](packages/foldkit-viz/) — chart primitives source and tests
- [`packages/effect-three/`](packages/effect-three/) and [`packages/effect-three-foldkit/`](packages/effect-three-foldkit/) — 3D core and Effect UI adapter; read [`docs/effect-three/`](docs/effect-three/) before changing them

The demo app in [`apps/web/`](apps/web/) is the primary integration test environment and serves as the reference implementation for the packages.

The root lint uses `@opsydyn/oxlint-effect` 2.x (Effect 4 policy). Twelve rules new
in its 2.x preset already have findings in this repo, so they start off; they are
listed with their finding counts in [`oxlint.config.ts`](oxlint.config.ts) as an
adoption backlog.

The promo Signal desk at `/examples/signals/` composes quality-aware observations, an independent captured baseline and caller-owned instant events. Exact event guides retain separate source provenance without treating temporal proximity as causation. See the [event-lane qualification](docs/superpowers/specs/2026-10-05-signal-event-lane-qualification.md) for local evidence and remaining device/accessibility gates.
