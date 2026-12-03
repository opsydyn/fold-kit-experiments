# How much of the Effect UI renderer we use

An assessment from 3 December 2026, on Effect `4.2.0`. The question was whether the
monorepo, and Złóż in particular, uses the Effect UI renderer to its full potential compared
with the FoldKit version it was ported from.

**Finding: no, but the gap is small and mostly ours. We use nearly everything the renderer
does automatically, and `h.lazy` as a like-for-like replacement for FoldKit's `createLazy`.
We use almost none of what is new by choice, and most of that would not pay here. The waste
that matters is where our own code gives the renderer a changed Model or an unmemoised
subtree when nothing changed.**

## How it was done

Nineteen agents: readers of the renderer source and of our code, probes that ran code, and
adversarial checkers that tried to break every lead, mostly by running the probe again.
Their returned results are in
[`evidence/2026-12-03-renderer-leverage/results`](https://github.com/opsydyn/fold-kit-experiments/tree/main/docs/assessments/evidence/2026-12-03-renderer-leverage/results)
and the probe scripts in
[`probes`](https://github.com/opsydyn/fold-kit-experiments/tree/main/docs/assessments/evidence/2026-12-03-renderer-leverage/probes).
Run one from that folder with `bun --conditions=production <file>.ts`.

Read every number with these limits in mind:

- Timings are JavaScript on Effect UI's test host under Bun, with no layout or paint.
  Nothing was measured in a browser.
- Timings moved by up to 1.5 times between runs on a shared machine. Counts and ratios
  reproduced exactly; milliseconds did not.
- Timings use the production build unless they say otherwise. The dev build of `effect/ui`
  walks every rendered tree after each render, and plain `bun` runs it.

## What the renderer does

Verified by reading `effect/src/ui` and by probes on the test host.

- `update` runs synchronously for each message. Rendering flushes once per tree on a
  microtask. There is no animation-frame batching, except that the host coalesces
  element-level `pointermove`.
- Only dirty component instances render. A Model is compared by reference: an `update` that
  returns the same Model renders nothing.
- A child component is skipped when its props are equal. Props are compared shallowly, then
  by deep structural equality, with functions by reference.
- `h.lazy(fn, ...args)` compares `fn` and every argument with `===`. A hit skips the
  function and the patch of that subtree. Its cache is per component instance and keyed by
  the first argument alone. It misses on an inline function, on a freshly built object
  argument, and on a second call in one render that shares a first argument.
- When an outer `h.lazy` hits, the entries of any `h.lazy` nested inside it are discarded,
  so the next outer miss rebuilds everything inside. A child component keeps its own store.
- Returning the same node object skips its patch. Keyed lists make the fewest possible moves.
- A shared Atom re-renders exactly its readers.
- Bound children (`Component.child`, `Component.childMany`) keep their Model while unplaced,
  but all of them start with the parent and their DOM nodes are rebuilt on each placement.
  Upstream warns against binding the rows of a long list.

One frame with 1 of 1,000 rows changed, production build:

| Shape                                    | Per frame |
| ---------------------------------------- | --------: |
| No memoisation                           |    1.6 ms |
| Wrapper rebuilt, body behind `h.lazy`    |    1.2 ms |
| Whole row behind `h.lazy`                |    0.3 ms |
| Child component per row                  |    0.4 ms |
| Component per row reading an Atom family |   0.08 ms |

## Złóż

Measured on the real `graphSurface` with the editor's own reducer, 1,000 nodes and 999 edges.

| Frame            | Culling off | Culling on, 1440 by 900 |
| ---------------- | ----------: | ----------------------: |
| Node drag        | 29 to 44 ms |               2 to 4 ms |
| Pan              |       28 ms |                  1.6 ms |
| Selection change |       28 ms |                  1.7 ms |

- **Node internals are memoised and hit.** A drag frame makes 4,000 `h.lazy` calls and
  misses none. The editor preserves object identity: one node object changes per drag frame,
  and no edge or port.
- **What is rebuilt each frame is one wrapper per node and four elements per edge.** At 1,000
  nodes that is 5,002 of the 9,002 elements in the view. With culling it is 279 of 475.
- **Edges are the largest cost and have never been memoised**, under FoldKit or now. In the
  production build they are about 58% of the view work, node wrappers about 40%, and the
  editor update 3%.
- **A memo per edge alone took the view from 28.5 ms to 11.6 ms.** It takes the edge, its two
  endpoint nodes and the selected flag. It does not take the host's options object, so it
  needs no promise from hosts.
- **A whole-node memo needs a promise from hosts.** It hits 999 of 1,000 nodes when the
  options object is stable, and misses all 1,000 when a host builds its options inline, as
  Teams does. That would then be slower than today.
- **Two smaller costs in our own view code.** Edge endpoints are found by scanning the node
  array twice per edge, 3.4 ms per frame against 0.3 ms with a Map. Chained `.attr()` calls
  copy the builder each time; one `.attrs({...})` saved about 4 ms across 1,000 nodes and
  their edges, measured in isolation.
- **Culling has two limits.** It removes nothing when the board is zoomed out, and it keeps
  every edge for a host that customises edge geometry or drawing, as the demo does.
- **Pan and selection cost what a drag costs**, because the whole view is rebuilt for one or
  two DOM operations.

Against the FoldKit adapter: a drag frame is better now, because FoldKit's node caches only
applied when the gesture was idle or a pan. Its opt-in whole-layer cache for those two cases
was not ported; only the demo used it, behind a toggle that defaulted off.

The decision recorded in [the drag frame spike](../spikes/zloz-drag-frame.md) not to memoise
the whole node still holds for Teams. Its numbers came from a dev-build run, which put edges
at 21% of the frame, and it never considered an edge memo.

`groupSurfaceV3` has no memo and no culling, which the roadmap already records. A new
finding there: when the demo's protection is on, the host builds its policy closures on
every call, so the plan cache misses and the plan runs a second time in the view, 119 ms per
frame at 1,000 nodes against 0.02 ms with stable closures.

## Teams

The board is one component of about 4,000 lines with a 56-field Model and no child
components. Measured on its real `init`, `update` and `view`.

- **Every pointer move over the canvas re-renders the whole board, hover included.** A move
  with no gesture changes only the identity of `editor` (`bridge.ts` spreads it with fresh
  `past` and `future` arrays) and `Model.cursor`, which the view never reads. The full view
  then runs for no DOM change: 7 to 9 ms at 250 nodes, 13 to 16 ms at 1,000. The same line
  existed under FoldKit, where one render per frame capped it. About two thirds of that time
  is our view code, not the renderer.
- **The assessment inspector rebuilds one `<option>` per edge on every render**: 4 to 6 ms at
  2,000 edges. Behind one `h.lazy` it costs under 1 ms.
- **FoldKit's whole-canvas memo was dropped in the port.** Typing in the label, find or
  assessment inputs now rebuilds the canvas view. One `h.lazy` cannot restore it, because of
  the nested-entry rule above. A canvas child component would: in a probe it kept its inner
  memos, and it was also skipped on a hover-shaped change to its props.
- **Four `h.lazy` calls are keyed on a boolean**, so one or two of them miss on every render.
  Each rebuilds one button.
- Memos inside the canvas hit. Queries and stream persistence would not replace the feed,
  edit and reconnect logic, which `update` has to reconcile in one synchronous step.

## Compared with the FoldKit version

|                   |                                                                                                                                                                                                                        |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Better**        | Złóż node memos during drags; hydration that adopts the DOM; shared Atoms between islands; delegated events; minimal keyed moves                                                                                       |
| **Same shape**    | One component per island, the same reducers and Commands; 13 of the Teams editor's 14 memo slots carried over                                                                                                          |
| **Worse**         | Three memos dropped (Teams canvas, the explore histogram, the Złóż layer cache); rendering per microtask where FoldKit rendered once per frame; boolean-keyed memos collide; the exact memo-reuse test became a budget |
| **Lost leverage** | `dataset-explorer` used FoldKit's query helper and the tech radar five of its widgets; both are hand-written now                                                                                                       |

Flattening FoldKit's `h.submodel` sites lost no rendering work: a submodel mapped messages
and never skipped a view.

## What we use well

- The Astro renderer calls the renderer's own server and hydration entry points, adopts the
  DOM, and does not limit an island to one component.
- State shared between islands goes through Atoms and one registry.
- Złóż's mounts, and the effect-three adapter's single mount with Schema arguments, follow
  the upstream pattern. Three.js frames never go through `update`.
- The million-point chart caches geometry outside the tree and returns the same Model when
  the nearest row is unchanged. It is the pattern the Złóż apps should copy.
- Exporting view functions that take `h` is what upstream recommends for stateless library
  markup.

## What to do, in order

| #   | Change                                                                                                                                           | Measured benefit                                            | Effort          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- | --------------- |
| 1   | Stop changing the Teams Model on a hover move                                                                                                    | One full board view per pointer event                       | Medium          |
| 2   | Memoise Złóż edges                                                                                                                               | About 60% of an unculled frame                              | Medium          |
| 3   | Index edge endpoints by a Map; set attributes with one `.attrs` call                                                                             | 2 to 4 ms each, unculled                                    | Small           |
| 4   | Memoise the assessment options                                                                                                                   | 4 to 6 ms per render at 2,000 edges                         | Small           |
| 5   | Hoist the group workbench's policy closures                                                                                                      | A second 119 ms plan per frame, demo and qualification only | Small           |
| 6   | Guard rails: upstream's `expectLazyReused`, string keys for the four memos, the histogram memo, a check that a build holds the production module | Catches these regressions                                   | Small           |
| 7   | Teams canvas as a child component                                                                                                                | Unknown after 1 and 4: measure again first                  | Medium to large |

Smaller items found on the way: the Astro renderer passes no root `key`, so two islands of
one component would share `h.id` ids; the `apps/web` smoke test builds under `NODE_ENV=test`
and so bundles the dev module; `CLAUDE.md` still prescribes `Got*` messages with an example
that does not exist, and calls `dataset-explorer` the KeyedQuery example.

## Not worth doing

- **A component or an Atom per node.** After node and edge memos about 1.4 ms of view work is
  left at 1,000 nodes, and both would break the host-owned Model that undo and collaboration
  are written against.
- **Bound children for rows**, for the reasons above.
- **`Canvas.view`, `VirtualList` or a custom host for Złóż.** The canvas vocabulary repaints
  a whole scene and has no hit testing; the list windows a scroll container, not a pan and
  zoom plane.
- **Stream queries for the board feed**, the Router, and streaming server rendering, which
  upstream does not have.
- **Wrapping the Teams canvas in one `h.lazy`**, because of the nested-entry rule.

## Not established

- Cost in a browser, for any of this.
- How many pointer moves a browser delivers per frame. That decides whether rendering per
  microtask costs anything during a drag, since Złóż listens natively and sends one message
  per event.
- Whether deployed bundles hold the production module. The resolution chain and five of six
  local builds say they do; the deployed files were not fetched.
- Real board sizes. The fixtures have about one or two edges per node.
