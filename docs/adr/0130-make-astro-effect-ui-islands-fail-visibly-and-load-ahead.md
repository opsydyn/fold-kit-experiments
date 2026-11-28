# ADR 0130 — Make Astro Effect UI islands fail visibly and load ahead

Accepted on 2026-11-28 for `@opsydyn/astro-effect-ui`. The apps consume the renderer
from npm, so none of this reaches them until it is next published.

## Context

A review of the renderer for production use found it correct when everything works and
cheap on the server: 0.07 ms to render a small component and 0.29 ms for one of 300
nodes. The state it embeds is escaped, and production bundles carry none of Effect UI's
development checks. What it lacked was any handling of failure, and a way to avoid the
network on first interaction.

1. **Failures were invisible.** Effect UI empties the container of a root that fails.
   A component that threw on the server left an empty island and a 200. One that threw
   in the browser wiped the server's markup, and Astro still marked the island
   hydrated. The only trace was a console line.
2. **`client:interaction` gave up after one failure.** It removed its listeners
   whatever went wrong, so a dropped connection left the island inert until a reload.
   From Astro 7 a failed import is answered with a stand-in hydrator, so the directive
   took it for success and replayed the held clicks into markup nothing listened to.
   Errors it caught never reached `astro:hydration-error`.
3. **New props for a kept island were dropped.** Astro calls a renderer again when an
   island's `props` attribute is written, as it is for `transition:persist`. The
   renderer returned its first activation.
4. **The first interaction paid for a module waterfall.** On `/charts` it is 22 files
   in four levels, 461 KB, with nothing fetched ahead.
5. **Each app configured Vite by hand.** Web lists `effect` and `@effect/ui` for
   prebundling to stop the dev server reloading the page during input.

## Decision

1. **A failed island is closed, restored and reported.** The renderer passes Effect
   UI a root `fallback`, which is how it learns of a failure at any time. It then
   closes the island's runtime, puts back the markup the island had before it started
   (the server's render, or the `client:only` fallback), sets `data-effect-ui-failed`
   and raises `effect-ui:error` with `{ error, phase }`. A failure while activating
   also rejects, so Astro reports it as it does for other frameworks.
2. **A static component that renders nothing fails the build.** With no client
   directive nothing would ever fill the hole. A prerendered page throws; a page
   rendered for a request is answered and logs `[astro-effect-ui] …`. With a
   directive, Effect UI's own rule holds: the browser builds the component.
3. **`client:interaction` retries code, not components.** Code that does not arrive is
   asked for again on the next interaction, three times in all, and the island stays
   as markup meanwhile. A component that fails to hydrate is reported once and left.
   The directive raises `astro:hydration-error` for both, as Astro's directives do.
   Success is read from the `ssr` attribute, which every supported Astro clears on
   hydration, so the directive needs no knowledge of the stand-in hydrator.
4. **Changed props rebuild a kept island.** A root's props are fixed once it starts
   and Effect UI offers no way to replace them, so the old runtime is closed and the
   component is mounted fresh. Its Model starts over. Unchanged props do nothing.
5. **`preload` fetches an island's code ahead of the interaction.**
   `client:interaction={{ preload: 'visible' | 'idle' }}` calls Astro's loader early
   and hydrates only on interaction. It imports the modules rather than adding
   `modulepreload` links: a browser may or may not follow a preloaded module's
   imports, and the waterfall is the cost being removed.
6. **The integration sets Vite's prebundling and deduplication** for `effect` and
   `@effect/ui`.

## Measurements

The built Web app, served locally, with the built renderer in place of the published
one. The network was held to 100 ms latency and 5 Mbit/s.

| First hover on a gallery chart | Until the read-out | Fetched before the hover |
| ------------------------------ | ------------------ | ------------------------ |
| No preload                     | about 950 ms       | 2 KB                     |
| `preload: 'visible'`           | about 30 ms        | 451 KB in 26 files       |
| `preload: 'idle'`              | about 30 ms        | every chart, 66 files    |

With the connection dropped during the first hover and restored before the second, the
new directive hydrated the chart on the second hover. The published one did not.

The directive Astro inlines in each page grew from 1.3 KB to 2.8 KB minified (0.7 KB
to 1.3 KB gzipped), and the renderer's own client code from 1.3 KB to 2.5 KB.

## Consequences

- An island that fails after a reader has used it goes back to the server's first
  render and stops responding. That is stale, but it is content rather than a blank.
  An app that wants its own message styles `[data-effect-ui-failed]`, or configures
  a failure view ([ADR 0131](0131-give-astro-effect-ui-islands-a-runtime-module.md)).
- The server's markup is kept as a string for as long as a hydrated island lives, so
  that it can be restored.
- A build that used to publish an empty static component now fails. That is intended.
- A kept island that receives new props loses its Model. `transition:persist-props`
  keeps it.
- `preload` trades bytes for latency, and `idle` on every island of a long page
  fetches all of them. The gallery does not use it yet.
- Web's hand-written prebundle list can go once it consumes this release.

## What followed

The same review found more, and the same pull request settled it:

- Services, a shared runtime, the server's wait and a configured failure view:
  [ADR 0131](0131-give-astro-effect-ui-islands-a-runtime-module.md). It also makes
  `@effect/ui` a peer dependency.
- Slots: [ADR 0132](0132-fill-effect-ui-slots-from-astro.md).
- The compatibility builds now check the prerender flag on Astro 5, 6 and 7. The
  renderer still reads it from a private Astro field, which has no public equivalent.
- The renderer's browser code and the inlined directive have a size budget.
