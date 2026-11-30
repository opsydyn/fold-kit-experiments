# Per-node state with UiAtom.family

A spike from 30 November 2026, on Effect UI snapshot `6679263`. It asks whether Złóż
should keep each node's state in an Effect Atom, read by a component per node, in place
of one Model for the graph.

**Finding: no.** Memoising the whole node inside the one Model gets nearly all of the
saving, and changes no ownership.

## What was measured

[`experiments/effect-ui-atom-nodes/measure.ts`](https://github.com/opsydyn/fold-kit-experiments/blob/main/experiments/effect-ui-atom-nodes/measure.ts)
mounts 1,000 nodes under Effect UI's test host and moves one of them for 100 frames, three
ways:

- **One Model.** One component holds the graph. Its view builds an element per node on
  every render and memoises each node's body with `h.lazy`, as Złóż's native view does
  for a node's title and notation.
- **One Model, node memoised.** The same component, with the whole node behind `h.lazy`,
  keyed by the node's record. The update keeps every other node's record, so only the
  moved one is built.
- **One Atom per node.** A component per node reads its member of a `UiAtom.family`. A
  writer outside the tree sets one member per frame.

It is a model of the question and not Złóż: there are no edges, routes, ports or
selection, and the test host has no layout or paint.

## Results

Several runs of three rounds on a 4-core machine. Times are for all 100 frames.

| Variant                  | Root renders | Node views built | 100 frames    | Mount       |
| ------------------------ | ------------ | ---------------- | ------------- | ----------- |
| One Model                | 100          | 100,000          | 360 to 430 ms | 6 to 27 ms  |
| One Model, node memoised | 100          | 100              | 220 to 280 ms | 5 to 14 ms  |
| One Atom per node        | 0            | 100              | 200 to 230 ms | 12 to 26 ms |

- The cost today is building 1,000 node elements per frame: about 1.7 ms of a 4 ms frame
  in this harness.
- Memoising the node removes that cost. It was 10% to 35% slower than one Atom per node,
  and the spread between runs is as wide as that gap.
- About 2 ms per frame remains in every variant. It is the harness settling 1,000 nodes
  after each frame, and a browser would not pay it.
- One Atom per node mounts about twice as slowly and holds 1,000 live subscriptions.

## Why not Atoms

- **The gain is available without them.** See the second row.
- **Złóż's contract is a pure reducer.** `updateEditor` takes the editor state and an
  event and returns the next state, and consumers keep that state in their own Model.
  Undo, delta replay and the collaborative feed are written against it. Node state in an
  `AtomRegistry` moves it outside that function, which is a redesign of the package's
  public API and not an optimisation.
- **An Atom resets when its last reader unmounts**, unless it is kept alive or given an
  idle time. A node that viewport culling takes off the canvas is such a reader, so every
  node Atom would need `Atom.keepAlive`, and with it 1,000 Atoms live for the life of the
  page.
- **Replay is not the obstacle.** Upstream's own test replays a family reader's log with
  `Story.fromLog` without divergence, so the message log does record what each reader
  read.

## What to do instead

Memoise the whole node view in `packages/foldkit-zloz/src/effect-ui-nodes.ts`. Two
conditions decide whether it works there, and neither was tested here:

- A node's record must keep its identity across an update that does not change it. The
  reducer spreads the graph in places, and a rebuilt record defeats the memo.
- Everything the node view reads has to be an argument: selection, the gesture in
  progress, the options. `h.lazy` compares arguments and a function must depend on
  nothing else.

Measure it on the 1,000-node qualification routes in the Zloz demo, in a browser, before
keeping it.

## Running it

```sh
bun experiments/effect-ui-atom-nodes/measure.ts
```
