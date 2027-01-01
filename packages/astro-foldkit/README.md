# @opsydyn/astro-foldkit

The earlier name of the Astro integration for Effect UI. From 1.x this package forwards
to [`@opsydyn/astro-effect-ui`](https://www.npmjs.com/package/@opsydyn/astro-effect-ui),
which holds the renderer and its documentation.

**Starting a new project? Install `@opsydyn/astro-effect-ui` instead.** This package
exists so that a project already installing `@opsydyn/astro-foldkit` keeps working.

## Why there are two packages

`@opsydyn/astro-foldkit` 0.x rendered FoldKit apps in Astro. When the components moved
to [Effect UI](https://github.com/Effect-TS/ui), the renderer was rewritten as a package
named for what it renders: `@opsydyn/astro-effect-ui`.

Rather than leave the old name behind, 1.x of this package became a forwarder. It has no
renderer of its own. It re-exports the renderer's three entry points and depends on it at
one exact version, so both import paths run the same code.

|                              | `@opsydyn/astro-effect-ui`             | `@opsydyn/astro-foldkit`                     |
| ---------------------------- | -------------------------------------- | -------------------------------------------- |
| What it is                   | The renderer                           | The earlier name, forwarding to the renderer |
| Start a new project with it  | Yes                                    | No                                           |
| Integration, `/component`    | Yes                                    | Yes, re-exported                             |
| `/runtime` (`defineIslands`) | Yes                                    | Yes, re-exported from `1.2.0`                |
| Versions                     | `1.0.0-next.*`, on `next` and `latest` | `1.x` forwards; `0.x` is the FoldKit runtime |

## Which version is which

| `@opsydyn/astro-foldkit` | Renders   | Renderer it depends on                        |
| ------------------------ | --------- | --------------------------------------------- |
| `1.0.0-next.7` (next)    | Effect UI | `@opsydyn/astro-effect-ui@1.0.0-next.7`       |
| `2.0.0`                  | Effect UI | `@opsydyn/astro-effect-ui@1.0.0-next.6`       |
| `1.2.3`                  | Effect UI | `@opsydyn/astro-effect-ui@1.0.0-next.4`       |
| `1.2.2`                  | Effect UI | `@opsydyn/astro-effect-ui@1.0.0-next.3`       |
| `1.2.1`                  | Effect UI | `@opsydyn/astro-effect-ui@1.0.0-next.2`       |
| `1.2.0`, `1.1.1`         | Effect UI | `@opsydyn/astro-effect-ui@1.0.0-next.1`       |
| `1.1.0`, `1.0.0`         | Effect UI | `@opsydyn/astro-effect-ui@1.0.0-next.0`       |
| `0.x`                    | FoldKit   | None. The FoldKit runtime, still installable. |

Islands that fail visibly, `client:interaction` preloading, runtime modules and slots
arrived in renderer `1.0.0-next.1`, so they need `1.1.1` or later of this package.
`1.1.0` lists them in its changelog but depends on the renderer from before them.
`/runtime` is forwarded from `1.2.0`.

## Install

```sh
npm install @opsydyn/astro-foldkit effect@4.2.3
```

`astro` (`>=5.0.0 <8`) and `effect` (`~4.2.0`) are peer dependencies. Effect UI is part of
`effect`, as `effect/ui`, and is unstable there, so the peer is held to one minor.

## What this package exports

Everything here is the renderer's own export under another path. The
[renderer's README](https://www.npmjs.com/package/@opsydyn/astro-effect-ui) documents
each in full.

### `@opsydyn/astro-foldkit`

| Export               | Same as                                           |
| -------------------- | ------------------------------------------------- |
| `effectUi` (default) | The default export of `@opsydyn/astro-effect-ui`  |
| `effectUi` (named)   | The same function                                 |
| `EffectUiOptions`    | `EffectUiOptions` from `@opsydyn/astro-effect-ui` |

```ts
import effectUi from '@opsydyn/astro-foldkit';
// astro.config.ts
import { defineConfig } from 'astro/config';

export default defineConfig({ integrations: [effectUi()] });
```

The options are the renderer's, all of them:

| Option           | Type      | Default | Meaning                                                                       |
| ---------------- | --------- | ------- | ----------------------------------------------------------------------------- |
| `interaction`    | `boolean` | `true`  | `false` registers neither the `client:interaction` directive nor its type.    |
| `runtime.server` | `string`  | none    | Path from the project root to a module that default-exports a server runtime. |
| `runtime.client` | `string`  | none    | The same for the browser.                                                     |

### `@opsydyn/astro-foldkit/component`

| Export           | Same as                                                    |
| ---------------- | ---------------------------------------------------------- |
| `astroComponent` | `astroComponent` from `@opsydyn/astro-effect-ui/component` |
| `IslandProps`    | `IslandProps` from `@opsydyn/astro-effect-ui/component`    |

```ts
import { astroComponent } from '@opsydyn/astro-foldkit/component';

import { Counter } from './counter';

export default astroComponent(Counter);
```

### `@opsydyn/astro-foldkit/runtime`

From `1.2.0`.

| Export                                 | Same as                                                 |
| -------------------------------------- | ------------------------------------------------------- |
| `defineIslands`                        | `defineIslands` from `@opsydyn/astro-effect-ui/runtime` |
| `ServerRuntime`, `ClientRuntime`       | The same types                                          |
| `IslandFailure`, `IslandFallback`      | The same types                                          |
| `AnyServerRuntime`, `AnyClientRuntime` | The same types                                          |

```ts
// src/islands.ts
import { defineIslands } from '@opsydyn/astro-foldkit/runtime';

export const islands = defineIslands<DeleteTodo | Flags>();
```

`islands.astroComponent`, `islands.serverRuntime` and `islands.clientRuntime` then work
as the renderer's README describes, and `effectUi({ runtime: { server, client } })` takes
the two modules.

### What is not forwarded

The rest of `/component`: `AstroComponent`, `Accepted`, `IslandRendererError`,
`IslandComponent`, `asIslandComponent` and `toAstro`. An app rarely names them. One that
does imports them from `@opsydyn/astro-effect-ui/component`, after installing the
renderer at the version this package depends on (see the table above), so the project
has one renderer.

## Moving to the renderer's name

Nothing behaves differently. Change the dependency and the import paths:

| From                               | To                                   |
| ---------------------------------- | ------------------------------------ |
| `@opsydyn/astro-foldkit`           | `@opsydyn/astro-effect-ui`           |
| `@opsydyn/astro-foldkit/component` | `@opsydyn/astro-effect-ui/component` |
| `@opsydyn/astro-foldkit/runtime`   | `@opsydyn/astro-effect-ui/runtime`   |

`client:only="astro-effect-ui"` already names the renderer under both packages.

## Moving from 0.x

0.x rendered FoldKit apps and had a different API. 1.x renders Effect UI components.

| 0.x import or option                                         | 1.x                                                                                                                |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Default integration from `@opsydyn/astro-foldkit`            | The same import still works and now registers the Effect UI renderer.                                              |
| `/define-app`, `lazyApp`, `defineApp`, or `prerender` option | Move the model, messages and view to `Html.component` and wrap it with `astroComponent` from `/component`.         |
| `/define-page`, Flags, or the `/server` document resolver    | Resolve request data, page metadata and layouts in Astro. Pass only public, serializable props into the component. |
| Build IDs and navigation messages                            | Use Astro's navigation and the Effect UI island scope.                                                             |
| Slots into an island                                         | Declare `slots` on the component and pass content from Astro, as the renderer's README shows.                      |

A project still on FoldKit can stay on the published 0.x releases.
