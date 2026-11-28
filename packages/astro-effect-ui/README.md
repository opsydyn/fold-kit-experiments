# Astro Effect UI renderer

`@opsydyn/astro-effect-ui` is the standalone integration used by the Astro
apps in this monorepo. The workspace and its staged archive are private.

Register `effectUi()` in Astro and export each Effect UI `Html.component`
through `astroComponent` from `@opsydyn/astro-effect-ui/component`. Astro owns
the page markup and hydration schedule. Pass serializable component props,
and choose a hydration directive only when the component needs a browser runtime.
`client:interaction` defers hydration until interaction, and
`client:only="astro-effect-ui"` skips server rendering.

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
  under `client:only`. It no longer responds. The island gets a
  `data-effect-ui-failed` attribute, for a style or a test to find, and raises
  `effect-ui:error`. The event bubbles; its `detail` is `{ error, phase }`, where
  `phase` is `activate` if the island never came alive and `run` if it failed later.
  A component that fails to hydrate is not retried.
- **Hydration fails under any directive.** The renderer rejects, so Astro reports it
  as it does for every framework: `astro:hydration-error` from Astro 7, a console
  error before that. `client:interaction` raises the same event itself.
- **A component renders nothing on the server.** With a client directive the browser
  builds it. With none, nothing ever would, so a prerendered page fails the build and
  a page rendered for a request is still answered, with a line on `console.error`
  that starts `[astro-effect-ui]`.

```ts
document.addEventListener('effect-ui:error', (event) => report(event.detail.error));
```

## Kept islands

A root's props are fixed once it starts. When an island kept across a navigation with
`transition:persist` is given different props, the component is rebuilt with them and
its Model starts over. Add `transition:persist-props` to keep the island as it is.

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
bun run ci:astro-compat
```

The build stages the distribution in `dist/`. The compatibility check packs the
standalone renderer and forwarding package and builds isolated Astro 5, 6 and 7
consumers. The [migration record](../../docs/assessments/2026-11-26-effect-ui-1.0-migration.md)
covers the candidate archives and browser verification.
