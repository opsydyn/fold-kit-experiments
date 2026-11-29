# @opsydyn/astro-effect-ui

Render [Effect UI](https://github.com/Effect-TS/ui) components in
[Astro](https://astro.build): on the server, as islands that hydrate on a schedule you
choose, or in the browser only.

Astro owns the page: its markup, request data, metadata and navigation. An Effect UI
component owns its model, messages, view and update. This package is the renderer
between the two.

## Which package: this one, or `@opsydyn/astro-foldkit`?

**Use this one.** `@opsydyn/astro-effect-ui` holds the renderer, the hydration code and
the whole API on this page.

[`@opsydyn/astro-foldkit`](https://www.npmjs.com/package/@opsydyn/astro-foldkit) is the
name the integration was first published under, when it rendered FoldKit apps. From 1.x
it contains no renderer of its own: it re-exports the integration and `astroComponent`
from this package, at one exact version, so a project that already installs the old name
keeps working. It does not re-export `/runtime`.

|                              | `@opsydyn/astro-effect-ui`        | `@opsydyn/astro-foldkit`                     |
| ---------------------------- | --------------------------------- | -------------------------------------------- |
| What it is                   | The renderer                      | The earlier name, forwarding to the renderer |
| Start a new project with it  | Yes                               | No                                           |
| Integration, `/component`    | Yes                               | Yes, re-exported                             |
| `/runtime` (`defineIslands`) | Yes                               | No                                           |
| Versions                     | `1.0.0-next.*`, on the `next` tag | `1.x` forwards; `0.x` is the FoldKit runtime |

## Install

```sh
npm install @opsydyn/astro-effect-ui@next effect@4.1.6 https://pkg.pr.new/Effect-TS/ui/@effect/ui@77dcd92
```

`astro`, `effect` and `@effect/ui` are peer dependencies. Your components are written
with Effect and Effect UI, so your project chooses the copy and there is only one.

| Peer         | Range        | Note                                                                                                                                            |
| ------------ | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `astro`      | `>=5.0.0 <8` | Each release is built and checked against Astro 5, 6 and 7.                                                                                     |
| `effect`     | `~4.1.0`     |                                                                                                                                                 |
| `@effect/ui` | `*`          | Effect UI has no npm releases yet, only snapshots installed by URL, which no range can name. `77dcd92` is the one this release was tested with. |

Node 22 or later.

## Quick start

Register the integration:

```ts
// astro.config.ts
import { defineConfig } from 'astro/config';
import effectUi from '@opsydyn/astro-effect-ui';

export default defineConfig({ integrations: [effectUi()] });
```

Write a component with Effect UI:

```ts
// src/counter/main.ts
import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Schema } from 'effect';

const Message = UiSchema.TaggedEnum({ Incremented: {} });

export const Counter = Html.component({
  name: 'Counter',
  props: Schema.Struct({ start: Schema.Int }),
  model: Schema.Int,
  message: Message,
}).make({
  init: ({ props }) => props.start,
  update: ({ model }) => model + 1,
  view: (h, count) => h.button.on('click', Message.Incremented()).children(`Count: ${count}`),
});
```

Hand it to Astro from a TypeScript module:

```ts
// src/counter/app.ts
import { astroComponent } from '@opsydyn/astro-effect-ui/component';

import { Counter } from './main';

export default astroComponent(Counter);
```

Use it like any Astro component. Props are checked against the component's schema:

```astro
---
import Counter from '../counter/app';
---

<Counter client:interaction start={3} />
```

## Choosing when an island hydrates

Astro renders the component's markup on the server whichever you choose. The directive
decides when, or whether, it gets a browser runtime.

| Directive                       | The component becomes interactive                               |
| ------------------------------- | --------------------------------------------------------------- |
| none                            | Never. Static markup, and no JavaScript for it.                 |
| `client:load`                   | As the page loads.                                              |
| `client:idle`                   | When the browser is next idle.                                  |
| `client:visible`                | When it scrolls into view.                                      |
| `client:media="(query)"`        | When the media query matches.                                   |
| `client:interaction`            | When a reader first presses, focuses or types in it. See below. |
| `client:only="astro-effect-ui"` | In the browser only. Nothing is rendered on the server.         |

### `client:interaction`

This directive comes with the integration. An island stays as the server rendered it,
with none of its code loaded, until someone uses it.

```astro
<Chart client:interaction={{ hover: true, preload: 'visible' }} />
```

| Option    | Type                  | Default | Effect                                                                                                                                                              |
| --------- | --------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hover`   | `boolean`             | `false` | A mouse pointer entering the island hydrates it too. Suits a chart or a card that only shows something on hover.                                                    |
| `preload` | `'idle' \| 'visible'` | none    | Fetch the island's code ahead of the first interaction: when the browser is next idle, or when the island is within 200 px of the viewport. Nothing hydrates early. |

- **Input made while the island loads is kept.** A click is held and replayed. A mouse
  resting on the island is replayed as `mouseenter`, once for each element under it,
  outermost first. Keys pressed in that moment are not replayed.
- **`preload` costs the download.** `idle` on every island of a long page fetches all
  of them. On a 100 ms, 5 Mbit/s connection a first hover answered in about 950 ms
  without it and about 30 ms with it.
- **`astro check` knows the attribute.** The integration declares its type.

## API

### `@opsydyn/astro-effect-ui`

#### `effectUi(options?)`: default export

Returns the Astro integration. It registers the renderer and the `client:interaction`
directive, and sets up Vite (see [Vite](#vite)).

| Option           | Type      | Default | Meaning                                                                                                                         |
| ---------------- | --------- | ------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `interaction`    | `boolean` | `true`  | `false` registers neither the `client:interaction` directive nor its type.                                                      |
| `runtime.server` | `string`  | none    | Path from the project root to a module that default-exports a server runtime. See [Services](#services-and-the-island-runtime). |
| `runtime.client` | `string`  | none    | The same for the browser.                                                                                                       |

#### `EffectUiOptions`

The type of that options object.

### `@opsydyn/astro-effect-ui/component`

#### `astroComponent(component)`

Takes an Effect UI component and returns what Astro imports. The result accepts the
component's props, typed from its schema.

It accepts only a component that needs no services beyond the HTML host. For one that
issues a `Command.Service`, or needs any other service, the call is a type error naming
what is missing: use `defineIslands` instead.

#### Types

| Export                | What it is                                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `AstroComponent<C>`   | What `astroComponent` returns for component `C`: a function of its props.                                                |
| `Accepted<C, P>`      | The check `astroComponent` applies: `unknown` when services `P` cover what `C` needs, else an error type naming the gap. |
| `IslandProps`         | The props an island may take: an object.                                                                                 |
| `IslandRendererError` | The tagged error the renderer fails with, carrying a `message` and an optional `cause`.                                  |

`asIslandComponent`, `toAstro` and `IslandComponent` are also exported. The renderer's
own entry points use them; an app has no need to.

### `@opsydyn/astro-effect-ui/runtime`

#### `defineIslands<Services>()`

Names the services an app's islands may use, once, and returns three functions typed by
them.

| Returned               | Use                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------- |
| `astroComponent(c)`    | As above, but accepts a component whose needs `Services` cover.                                   |
| `serverRuntime(value)` | Describes what every server render shares. Default-export it from the `runtime.server` module.    |
| `clientRuntime(value)` | Describes what every island on a page shares. Default-export it from the `runtime.client` module. |

#### `ServerRuntime<Services>`

| Field    | Type                 | Meaning                                                                        |
| -------- | -------------------- | ------------------------------------------------------------------------------ |
| `layer`  | `Layer<Services, E>` | Provides the services. Required as soon as `Services` names one.               |
| `budget` | `Duration.Input`     | How long a render waits for Layers and queries. Effect UI's default is 500 ms. |

#### `ClientRuntime<Services>`

| Field      | Type                                                        | Meaning                                                                                           |
| ---------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `layer`    | `Layer<Services, E>`                                        | Provides the services. Required as soon as `Services` names one.                                  |
| `fallback` | `IslandFallback`                                            | The view shown in place of an island that failed. Without it the island keeps its earlier markup. |
| `onError`  | `(failure: IslandFailure) => Effect<void, never, Services>` | Runs in the page's runtime when an island fails.                                                  |

#### Other types

| Export             | What it is                                                                                                                        |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `IslandFailure`    | `{ error: unknown; phase: 'activate' \| 'run' }`: `activate` if the island never came alive, `run` if it failed later.            |
| `IslandFallback`   | A fallback view, as Effect UI's `BrowserHost.mount` takes it: `(result, h) => view`, where `result.cause` is why the root failed. |
| `AnyServerRuntime` | A server runtime whatever its services, as the renderer receives it.                                                              |
| `AnyClientRuntime` | The same for the client.                                                                                                          |

### What the renderer puts on the page

| Name                                          | Where                        | Meaning                                                                               |
| --------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------- |
| `effect-ui:error`                             | Event on a failed island     | Bubbles. `detail` is an `IslandFailure`.                                              |
| `data-effect-ui-failed`                       | Attribute on a failed island | For a style or a test to find. Removed if the island is rebuilt.                      |
| `astro:hydration-error`                       | Event, from Astro 7          | Raised by Astro when hydration rejects, and by `client:interaction` itself.           |
| `astro-effect-ui.render`                      | Span                         | Around each server render, with a `component` attribute.                              |
| `astro-effect-ui.activate`                    | Span                         | Around each island start in the browser, with the same attribute.                     |
| `data-effect-ui-root`, `data-effect-ui-state` | Inside an island             | The component's root and its serialised state. Written and read by the renderer only. |

## Slots

An Effect UI component declares the places a parent can fill, and its view places them.
Astro is that parent:

```ts
export const Card = Html.component({
  name: 'Card',
  props: Schema.Struct({ title: Schema.String }),
  model: Schema.String,
  message: Schema.Never,
  slots: ['default', 'footer'],
}).make({
  init: ({ props }) => props.title,
  update: ({ model }) => model,
  view: (h, title) =>
    h.section.children(h.h2(title), h.slots.default, h.footer.children(h.slots.footer)),
});
```

```astro
<Card client:load title="Welcome">
  <p>Rendered by Astro.</p>
  <small slot="footer">And so is this.</small>
</Card>
```

- **The content is Astro's markup**, and may hold other islands.
- **Hydration keeps the server's nodes.** A slot the view removes and places again gets
  the same nodes back, so an island inside it keeps running.
- **A static component gets the content with nothing around it.**
- **An undeclared slot is an error** that names the slots the component does declare.

## Services and the island runtime

Name the app's services once, and use the wrapper that knows them:

```ts
// src/islands.ts
import { defineIslands } from '@opsydyn/astro-effect-ui/runtime';

export const islands = defineIslands<DeleteTodo | Flags>();
```

```ts
// src/effect-ui.client.ts: everything the islands of a page share
export default islands.clientRuntime({
  layer: Layer.merge(DeleteTodo.layer, Flags.layer),
  fallback: (_failure, h) => h.p.class('island-failed').children('This part could not load.'),
  onError: (failure) => reportToTelemetry(failure),
});
```

```ts
// src/effect-ui.server.ts: everything a server render shares
export default islands.serverRuntime({
  layer: Layer.merge(DeleteTodo.layer, Flags.layer),
  budget: '200 millis',
});
```

```ts
// astro.config.ts
effectUi({
  runtime: { server: './src/effect-ui.server.ts', client: './src/effect-ui.client.ts' },
});
```

Then `islands.astroComponent(TodoList)` accepts a component whose needs those services
cover.

- **One runtime on each side.** The client layer is built once, when the first island
  on a page starts, and every island runs in it. The server layer is built once for the
  process, or for the isolate on Cloudflare Workers.
- **Request data goes in props.** The server layer outlives a request, so it must not
  hold request data. An island also runs again in the browser, where no request exists.
- **Two modules, so server code stays on the server.** A server layer often imports
  code that must never reach the browser. Either module may be left out.
- **Tracing and logging use Effect's own channels.** Renders and activations run inside
  the spans listed above, and the renderer's log lines go through Effect's logger, so a
  tracer or a logger in the layer sees them.
- **Requirements typed as `any` are let through**, since nothing can be read from them.

## When something fails

A page keeps working when one island does not.

- **The code does not arrive.** `client:interaction` leaves the island as the server
  rendered it and asks again on the next interaction, three times in all. Clicks held
  during a failed attempt are dropped. After the third attempt the island is plain
  markup.
- **The component fails**, while it hydrates or at any time later. Its runtime is
  closed and the island shows the server's markup again, or its fallback content
  under `client:only`. It no longer responds. With a `fallback` in the client runtime
  that view is shown in its place instead. The island gets `data-effect-ui-failed`,
  raises `effect-ui:error`, and the runtime's `onError` runs. A component that fails
  to hydrate is not retried.
- **Hydration fails under any directive.** The renderer rejects, so Astro reports it
  as it does for every framework: `astro:hydration-error` from Astro 7, a console
  error before that.
- **A component renders nothing on the server.** With a client directive the browser
  builds it. With none, nothing ever would, so a prerendered page fails the build and
  a page rendered for a request is still answered, with an error logged through
  Effect's logger that starts `[astro-effect-ui]`.

```ts
document.addEventListener('effect-ui:error', (event) => report(event.detail.error));
```

## Kept islands

A root's props are fixed once it starts. When an island kept across a navigation with
`transition:persist` is given different props, the component is rebuilt with them and
its Model starts over. Add `transition:persist-props` to keep the island as it is.

## Vite

The integration prebundles `effect`, `@effect/ui` and `@effect/ui/html`, so the dev
server does not discover them on the first island and reload the page. It also resolves
`effect` and `@effect/ui` once, so the renderer and your components share one copy. An
app needs neither setting in its own config.

## Why it works this way

The decisions behind this page are recorded in the repository:

- [Hydrate on interaction](https://github.com/opsydyn/fold-kit-experiments/blob/main/docs/adr/0129-hydrate-gallery-charts-on-interaction.md)
- [Fail visibly and load ahead](https://github.com/opsydyn/fold-kit-experiments/blob/main/docs/adr/0130-make-astro-effect-ui-islands-fail-visibly-and-load-ahead.md)
- [The island runtime module](https://github.com/opsydyn/fold-kit-experiments/blob/main/docs/adr/0131-give-astro-effect-ui-islands-a-runtime-module.md)
- [Slots filled from Astro](https://github.com/opsydyn/fold-kit-experiments/blob/main/docs/adr/0132-fill-effect-ui-slots-from-astro.md)

## Working on this package

```sh
bun run --filter @opsydyn/astro-effect-ui build
bun run --filter @opsydyn/astro-effect-ui test
bun run --filter @opsydyn/astro-effect-ui size:check
bun run ci:astro-compat
```

- **The build stages the npm package in `dist/`**, with this README. The workspace
  manifest is private; the staged one is what gets published.
- **The size check** holds the renderer's browser code and the inlined directive to
  `etc/bundle-budget.json`.
- **The compatibility check** packs this package and the forwarding one, then builds
  isolated Astro 5, 6 and 7 projects from [its fixture](https://github.com/opsydyn/fold-kit-experiments/tree/main/packages/astro-effect-ui/test/compat/fixture),
  which covers slots, a runtime module on each side, and the prerender flag.
- **Publishing** goes through the `effect-ui-next` train, described in the
  [migration record](https://github.com/opsydyn/fold-kit-experiments/blob/main/docs/assessments/2026-11-26-effect-ui-1.0-migration.md).
