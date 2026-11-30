# Where a Złóż drag frame goes

A spike from 30 November 2026, on Effect UI snapshot `6679263`. The
[per-node Atom spike](per-node-atoms.md) proposed memoising the whole node view in Złóż.
This one measures a real drag first, to see what that would save.

**Finding: do not memoise the node view. Viewport culling already does the job where it
is on, and the group workbench has a much larger cost elsewhere.**

## What was measured

A node dragged across the 1,000-node qualification graph, on Effect UI's test host: the
real reducer, the real view and the real renderer, with no layout or paint. Two scripts
in
[`experiments/zloz-node-memo`](https://github.com/opsydyn/fold-kit-experiments/tree/main/experiments/zloz-node-memo)
answer the surface's input mount with `NodeDragStarted` and then one `PointerMoved` per
frame.

- `surface.ts` drives `updateEditor` and `graphSurface`. Teams uses this pair, with
  viewport culling on.
- `group-workbench.ts` drives the qualification route's own component, which uses
  `updateGroupWorkbenchV3` and `groupSurfaceV3`.

## Results

| Path                       | Nodes | Per frame |
| -------------------------- | ----- | --------- |
| `graphSurface`, no culling | 100   | 5 ms      |
| `graphSurface`, no culling | 1,000 | 40 ms     |
| `graphSurface`, culling on | 1,000 | 5 ms      |
| Group workbench            | 100   | 82 ms     |
| Group workbench            | 1,000 | 809 ms    |

Culling was measured on a 1440 by 900 surface at the fixture's starting zoom.

### `graphSurface` without culling

A CPU profile of sixty frames at 1,000 nodes:

| Part                                     | Share of the run |
| ---------------------------------------- | ---------------- |
| Building node views                      | 26%              |
| Building edge strokes and their geometry | 21%              |
| The renderer comparing old and new       | 10%              |
| The reducer                              | 3%               |

Memoising every node could save about a quarter of a frame, and the edges cost almost as
much again.

### `graphSurface` with culling

The frame is an eighth of the unculled one, because only the nodes and edges on the
surface are built. Node views are about a tenth of what remains, around half a
millisecond.

### The group workbench

Four fifths of a frame is `planGroupOperationV3`. The reducer plans the whole move on
every pointer move, and the view plans it again to draw the transient geometry: the
source says the preview is recomputed "through the same live planner used at release".
Each plan captures and freezes a bounded copy of the document, reviews the transaction,
and compares history values by serialising them. That cost grows with the graph and not
with what moved, so 1,000 nodes take ten times as long as 100.

### In a browser

The same drag on the built demo in Chromium, with
[`group-drag-frame-browser.mjs`](https://github.com/opsydyn/fold-kit-experiments/blob/main/apps/zloz-demo/evidence/group-drag-frame-browser.mjs):
press a node's drag handle, move the pointer three pixels at a time, and time each move
to the next animation frame.

| Route                      | Median frame | Slowest frame |
| -------------------------- | ------------ | ------------- |
| `/qualification/100-flat`  | 83 ms        | 155 ms        |
| `/qualification/1000-flat` | 654 ms       | 1,260 ms      |

The browser agrees with the test host. At 1,000 nodes the route cannot follow a pointer,
and at 100 it runs at about twelve frames a second.

## Why not memoise the node view

- **The saving is small where it matters.** Teams has culling on, and its node views
  cost about half a millisecond of a five-millisecond frame.
- **The node view reads more than the node.** It takes the whole editor and the surface's
  options. `h.lazy` reuses a view only when every argument is the same value as last
  time, and the editor is a new value after every event.
- **The options are callbacks.** `nodeNote`, the policy and the shell renderers are the
  consumer's functions, and Teams builds them in its view from its own state. A memo
  cannot know one would answer differently now, so it would need a new promise in the
  public API that they depend on nothing else.
- **Zoomed out, edges cost the same again.** With every node on the surface culling
  removes nothing, and a node memo would leave three quarters of the frame.

## What to do instead

1. **Turn culling on** where a large graph is drawn without it. It is an option on the
   surface and needs no change to the package.
2. **Stop the group workbench planning twice a frame.** The view could draw from the plan
   the reducer just made, and the planner could be asked whether a pointer move needs
   the full review at all. This is the largest cost found, and it is in a route named as
   the performance fixture.

## What was fixed

Two changes in `@opsydyn/foldkit-zloz`, the same day, neither to a public type:

- **The view draws from the reducer's plan.** The workbench keeps the plan it last made
  for a gesture value and gives it to the view, when the editor is the same one and the
  policy holds the same functions.
- **The editor stops rebuilding documents it already checked.** One plan captured the
  whole document several times over and compared it as text three times, almost always
  a document the editor had itself published. A published document is frozen all the way
  down, so the editor's own checks now take it as it is, and a value compared with
  itself is equal without serialising it. `captureGroupDocumentV3` still returns its own
  copy.

| Measure                                  | Before | After  |
| ---------------------------------------- | ------ | ------ |
| Reducer and transient graph, 100 nodes   | 95 ms  | 15 ms  |
| Reducer and transient graph, 1,000 nodes | 870 ms | 141 ms |
| Chromium, `/qualification/100-flat`      | 83 ms  | 50 ms  |
| Chromium, `/qualification/1000-flat`     | 650 ms | 283 ms |

The first two rows are
[`planner.ts`](https://github.com/opsydyn/fold-kit-experiments/blob/main/experiments/zloz-node-memo/planner.ts),
which runs the package's reducer from source. The Chromium rows were first taken with
the demo given the workspace's build by hand. Once `0.11.2` was published and the apps
moved to it, the built demo measured 50 ms and 267 ms.

What is left of a plan is real work: building and checking the moved graph twice, and
comparing every node of it with the one before. At 1,000 nodes the route is still far
from following a pointer, and this surface draws every node on each frame.

## Limits

- The `graphSurface` rows are from the test host only. The group workbench was also
  measured in Chromium, on one machine, with 30 frames at 100 nodes and 8 at 1,000.
- One fixture, flat, with one node dragged.
- The profile attributes time by function, and shares of nested calls overlap.

## Running it

```sh
COUNT=1000 CULL=1 bun experiments/zloz-node-memo/surface.ts
COUNT=1000 FRAMES=2 bun experiments/zloz-node-memo/group-workbench.ts
```
