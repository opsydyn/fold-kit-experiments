# Astro Effect UI renderer

`@opsydyn/astro-effect-ui` is the standalone integration used by the Astro
apps in this monorepo. The workspace and its staged archive are private.

Register `effectUi()` in Astro and export each Effect UI `Html.component`
through `astroComponent` from `@opsydyn/astro-effect-ui/component`. Astro owns
the page markup and hydration schedule. Pass serializable component props,
and choose a hydration directive only when the component needs a browser runtime.
`client:interaction` defers hydration until interaction, and
`client:only="astro-effect-ui"` skips server rendering.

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

A slot's content is Astro's markup, and may hold other islands. Hydration keeps the
nodes the server rendered, and a slot the view removes and places again gets the same
nodes back, so an island inside it keeps running. A static component gets the content
with nothing around it. Content for a slot the component does not declare is an error
that names the slots it does declare.

## Services and the island runtime

A component that issues a `Command.Service`, or needs any other service, cannot be
passed to `astroComponent`: the call is a type error that names what is missing. Name
the app's services once, and use the wrapper that knows them:

```ts
// src/islands.ts
import { defineIslands } from '@opsydyn/astro-effect-ui/runtime';

export const islands = defineIslands<DeleteTodo | Flags>();
```

```ts
// src/effect-ui.client.ts — everything the islands of a page share
export default islands.clientRuntime({
  layer: Layer.merge(DeleteTodo.layer, Flags.layer),
  fallback: (_failure, h) => h.p.class('island-failed').children('This part could not load.'),
  onError: (failure) => reportToTelemetry(failure),
});
```

```ts
// src/effect-ui.server.ts — everything a server render shares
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
cover, and each runtime's `layer` must provide all of them. The client layer is built
once, when the first island on a page starts, and every island runs in it. The server
layer is built once for the process, or the isolate on Workers, so it must not hold
request data: pass what belongs to a request as props. `budget` is how long a render
waits for Layers and queries; Effect UI's default is 500 ms. Renders and activations
run inside `astro-effect-ui.render` and `astro-effect-ui.activate` spans, and the
renderer's own log lines go through Effect's logger, so a tracer or a logger in the
layer sees them. Either module may be left out.

Requirements typed as `any` are let through, since nothing can be read from them.

`client:interaction` hydrates an island when a reader first presses, focuses or
types in it. With `client:interaction={{ hover: true }}` a mouse pointer entering it
does too, which suits a chart or a card that only shows something on hover. Input
made while the island loads is not lost: a click is held and replayed, and a mouse
resting on the island is replayed as `mouseenter`, one for each element under it,
the outermost first. Keys pressed in that moment are not replayed. The integration
declares the attribute for `astro check`; `effectUi({ interaction: false })`
registers neither the directive nor its type.

`preload` fetches an island's code before anyone touches it, so the first
interaction only has to hydrate: `{ preload: 'visible' }` when the island comes
within 200 pixels of the viewport, `{ preload: 'idle' }` when the browser is next
idle. Nothing hydrates early. On a 100 ms, 5 Mbit/s connection the gallery's first
hover answered in about 950 ms without it and about 30 ms with it. The cost is the
download itself, so `idle` on every island of a long page fetches all of them.

## When something fails

A page keeps working when one island does not.

- **The code does not arrive.** `client:interaction` leaves the island as the server
  rendered it and asks again on the next interaction, three times in all. Clicks held
  during a failed attempt are dropped. After the third attempt the island is plain
  markup.
- **The component fails**, while it hydrates or at any time later. Its runtime is
  closed and the island shows the server's markup again, or its fallback content
  under `client:only`. It no longer responds. With a `fallback` in the client runtime
  that view is shown in its place instead. The island gets a
  `data-effect-ui-failed` attribute, for a style or a test to find, and raises
  `effect-ui:error`. The event bubbles; its `detail` is `{ error, phase }`, where
  `phase` is `activate` if the island never came alive and `run` if it failed later.
  The runtime's `onError` runs as well. A component that fails to hydrate is not
  retried.
- **Hydration fails under any directive.** The renderer rejects, so Astro reports it
  as it does for every framework: `astro:hydration-error` from Astro 7, a console
  error before that. `client:interaction` raises the same event itself.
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

## Installing

`effect` and `@effect/ui` are peer dependencies: the app writes its components with
them, so it chooses the copy, and there is only one. Effect UI has no npm releases
yet, so its peer range is `*` and the app installs the snapshot it wants.

## Vite

The integration prebundles `effect`, `@effect/ui` and `@effect/ui/html`, so the dev
server does not discover them on the first island and reload the page, and resolves
`effect` and `@effect/ui` once, so the renderer and the app's components share one
copy. An app needs neither setting in its own config.

The [Astro migration guide](../astro-foldkit/README.md) has the configuration
and component examples. See the [Web greeting route](../../apps/web/src/pages/greeting.astro)
for request-time rendering and the [static route](../../apps/web/src/pages/greeting-static.astro)
for prerendering.

```sh
bun run --filter @opsydyn/astro-effect-ui build
bun run --filter @opsydyn/astro-effect-ui size:check
bun run ci:astro-compat
```

The build stages the distribution in `dist/`. The size check holds the renderer's
browser code and the inlined directive to `etc/bundle-budget.json`. The compatibility
check packs the standalone renderer and forwarding package and builds isolated Astro
5, 6 and 7 consumers from [its fixture](test/compat/fixture), which covers slots, a
runtime module on each side, and the prerender flag. The [migration record](../../docs/assessments/2026-11-26-effect-ui-1.0-migration.md)
covers the candidate archives and browser verification.
