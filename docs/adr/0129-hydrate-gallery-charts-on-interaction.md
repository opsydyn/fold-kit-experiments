# ADR 0129 — Hydrate gallery charts on interaction, and let readers inspect them

Accepted on 2026-11-28 for the Web chart gallery (`/charts`). Review when
`@opsydyn/foldkit-viz` and `@opsydyn/astro-effect-ui` next publish, since Web
consumes both from npm.

## Context

The gallery embeds 49 charts. Forty-one are drawn from a plot spec by `specApp`,
a component with no Model and no messages, mounted without a `client:` directive.
They were server-rendered and could not respond to a pointer: the only hover was
the browser's `title` tooltip. This predates the Effect UI migration, which kept
the same seven `client:load` islands.

Measured on the built app before this change:

- The Worker rendered the page on every request: 1,049 KB of HTML (206 KB
  gzipped), 60 to 100 ms locally.
- The seven `client:load` islands loaded 562 KB of JavaScript (194 KB gzipped)
  when the page opened, though all seven sit below the first screen.

Thirty-nine of the spec charts already carry a title on each data mark (a bar, a
dot, an arc, a cell, a region), such as "Design: 42%".

## Decision

1. **Spec charts are inspectable.** `specApp` builds `inspectChart`
   (`apps/web/src/ui/inspect-chart`). Pointing at a titled mark, tapping it, or
   focusing the chart and pressing the arrow keys makes it the active mark. The
   other titled marks of that mark dim, a dot gets a ring, and its title is read
   out in a line under the chart (`aria-live="polite"`). A title that is only the
   measure is read with its `x` ("Jan: 42"). The Model is the active mark's index.
2. **One listener set serves a chart.** A mount forwards the pointer as facts
   about graphics, read from the SVG's structure (`.plot-facet`, `.plot-mark`, and
   the mark's children in order). It reports the graphic already under the
   pointer when it attaches. The published `plotChart` takes no per-mark handlers,
   and this needs none.
3. **They hydrate on interaction.** Each spec chart is mounted with
   `client:interaction={{ hover: true }}`. Nothing loads until a reader points at,
   focuses or taps a chart, and then only that chart hydrates. The seven richer
   charts move from `client:load` to `client:visible`.
4. **The page is prerendered.** Its data is fixed, so `/charts` is built once and
   served as a file.
5. **The adapter closes two gaps this found**, for its next release:
   - It injects the `client:interaction` attribute's type, so `astro check` accepts
     it. Web declares the type itself until then
     (`apps/web/src/client-directives.d.ts`).
   - After hydrating, the directive replays `mouseenter` for a mouse resting on
     the island, as it already replays clicks. A component that listens for
     `mouseenter` no longer misses the hover that hydrated it.

## Consequences

Measured on the built app after this change:

|                                               | Before                                  | After                     |
| --------------------------------------------- | --------------------------------------- | ------------------------- |
| JavaScript when the page opens                | 562 KB (194 KB gzipped)                 | 2 KB                      |
| Page HTML                                     | rendered per request, 60–100 ms locally | a static file             |
| HTML size                                     | 1,049 KB (206 KB gzipped)               | 1,081 KB (209 KB gzipped) |
| Spec charts that respond to a pointer or keys | 0 of 41                                 | 39 of 41                  |

- The first interaction loads 452 KB (159 KB gzipped): the Effect UI runtime
  (234 KB), foldkit-viz's plot compiler (86 KB) and the renderer (47 KB). It is
  cached for every later chart, each of which loads one small chunk. The first
  hover showed its value in about 170 ms locally, later charts in about 85 ms. A
  real network adds its latency to the first one.
- A key pressed in the moment between focusing a chart and its hydration is
  lost. The directive replays clicks and a resting hover, not keys.
- `density-contour` and `curve-comparison` have no titled marks, so they hydrate
  to the same chart with nothing to inspect.
- Every spec chart is now a tab stop.
- The pointer forwarder depends on the SVG structure foldkit-viz renders. A
  browser test and a unit test cover it.

## Options considered

- **`client:visible` for every chart.** Hover would work at once, but the runtime
  would load and hydrate for every chart a reader scrolls past.
- **Per-mark handlers in foldkit-viz's `plotChart`.** Cleaner, and Effect UI has
  `mouseenter` and `mouseleave` for it, but Web consumes the published package:
  it could not ship until a release. Worth doing in the package afterwards, and
  the adapter's hover replay is what such a component needs.
- **Preloading the chunks when a chart becomes visible.** It would remove the
  first hover's network wait, at the cost of the download for every reader.
  Left out until the wait is measured on the deployed site.
