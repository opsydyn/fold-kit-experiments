// Probe 8 (timing, secondary): the repository's own spike script
// experiments/effect-ui-atom-nodes/measure.ts, copied unchanged except for the header and
// the reporting loop at the end, run under the dev build (default conditions) and the
// production build. The dev build walks every rendered view tree to check child paths and
// sibling keys (kernel.ts:994-997, 1870; devOn.ts:10-24; paths.ts:160-180), so a timing
// taken with plain `bun file.ts` includes that walk.
//   bun p8-dev-vs-production-timing.ts
//   bun --conditions=production p8-dev-vs-production-timing.ts
// One warm-up round, then 7 measured rounds; the median of the 7 is reported.
import { Effect, Layer, Schema } from 'effect';
import { Atom, AtomRegistry } from 'effect/reactivity';
// Spike: one Model for a graph against one Atom per node, under Effect UI's test host.
// Run from the repository root: bun experiments/effect-ui-atom-nodes/measure.ts
//
// It is a model of the question, not Złóż: 1,000 nodes, one of them dragged for 100
// frames. See docs/spikes/2026-11-30-per-node-atoms.md for what it found.
import { Component, UiAtom, UiSchema, type View } from 'effect/ui';
import { Locator, TestHost } from 'effect/ui/testing';

const NODES = 1_000;
const FRAMES = 100;
const ids = Array.from({ length: NODES }, (_, index) => `n${index}`);

const Node = Schema.Struct({ x: Schema.Number, y: Schema.Number, label: Schema.String });
type Node = typeof Node.Type;
const start = (id: string, index: number): Node => ({ x: index * 10, y: 0, label: id });

const counts = { app: 0, wrapper: 0, body: 0, node: 0 };
const reset = () => {
  counts.app = 0;
  counts.wrapper = 0;
  counts.body = 0;
  counts.node = 0;
};

// One Model: the whole graph in one component, each node's body memoised, as Złóż does.
// Declared outside the view: a new function each render never matches the last one.
const body = <M>(h: View.H<M>, label: string) => {
  counts.body += 1;
  return h.el('span').children(label);
};
const Moved = UiSchema.TaggedEnum({ Moved: { id: Schema.String, x: Schema.Number } });
type Graph = Readonly<Record<string, Node>>;
const initial = (): Graph => Object.fromEntries(ids.map((id, index) => [id, start(id, index)]));
const moved = (graph: Graph, id: string, x: number) => ({
  ...graph,
  [id]: { ...graph[id]!, x },
});
// The test host has no dispatch, so one press stands in for one pointer frame.
const dragButton = <M>(h: View.H<M>, message: M) =>
  h.el('button').on('click', message).children('drag');

const Graph = Component.define({
  name: 'Graph',
  model: Schema.Record(Schema.String, Node),
  message: Moved,
}).make({
  init: initial,
  update: ($, { id, x }) => moved($.model, id, x),
  view: (h, model) => {
    counts.app += 1;
    return h.el(
      'div',
      dragButton(h, Moved.Moved({ id: 'n0', x: model.n0!.x + 1 })),
      ids.map((id) => {
        counts.wrapper += 1;
        const node = model[id]!;
        return h
          .el('div')
          .key(id)
          .attr('data-x', String(node.x))
          .children(h.lazy(body, node.label));
      }),
    );
  },
});

// One Model, with the whole node memoised on its own record. The update keeps every
// other node's record, so only the moved one is built.
const wholeNode = <M>(h: View.H<M>, node: Node) => {
  counts.wrapper += 1;
  return h
    .el('div')
    .key(node.label)
    .attr('data-x', String(node.x))
    .children(h.el('span').children(node.label));
};
const MemoGraph = Component.define({
  name: 'MemoGraph',
  model: Schema.Record(Schema.String, Node),
  message: Moved,
}).make({
  init: initial,
  update: ($, { id, x }) => moved($.model, id, x),
  view: (h, model) => {
    counts.app += 1;
    return h.el(
      'div',
      dragButton(h, Moved.Moved({ id: 'n0', x: model.n0!.x + 1 })),
      ids.map((id) => h.lazy(wholeNode, model[id]!)),
    );
  },
});

// One Atom per node: each node is a component that reads its own member.
const nodeAtom = Atom.family((id: string) =>
  Atom.make(start(id, Number(id.slice(1)))).pipe(Atom.keepAlive),
);
const Nodes = UiAtom.family(nodeAtom, { name: 'Node', schema: Node });
const NodeView = Component.define({
  name: 'NodeView',
  props: Schema.Struct({ id: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
  reads: { node: { owner: Nodes, select: (_model, props) => props.id } },
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    counts.node += 1;
    const node = h.reads.node;
    return h.el('div').attr('data-x', String(node.x)).children(h.el('span').children(node.label));
  },
});
const AtomGraph = Component.define({
  name: 'AtomGraph',
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    counts.app += 1;
    return h.el(
      'div',
      ids.map((id) => NodeView(h, { key: id, props: { id } })),
    );
  },
});

const ms = (from: number) => Math.round((performance.now() - from) * 10) / 10;

// oxlint-disable-next-line linteffect/no-effect-wrapper-alias -- Each round mounts and measures afresh.
const pressed = (graph: typeof Graph | typeof MemoGraph) =>
  Effect.gen(function* () {
    const mountedAt = performance.now();
    const root = yield* TestHost.mount(graph, {});
    yield* TestHost.settle;
    const mount = ms(mountedAt);
    reset();
    const draggedAt = performance.now();
    const drag = root.get(Locator.text('drag'));
    for (let frame = 1; frame <= FRAMES; frame += 1) {
      Locator.fire(drag, 'click');
      yield* TestHost.settle;
    }
    return { mount, drag: ms(draggedAt), ...counts };
  }).pipe(Effect.scoped, Effect.provide(TestHost.layer()));

const registry = AtomRegistry.make();
// oxlint-disable-next-line linteffect/no-effect-wrapper-alias -- Each round mounts and measures afresh.
const oneAtomEach = Effect.gen(function* () {
  const mountedAt = performance.now();
  yield* TestHost.mount(AtomGraph, {});
  yield* TestHost.settle;
  const mount = ms(mountedAt);
  reset();
  const draggedAt = performance.now();
  for (let frame = 1; frame <= FRAMES; frame += 1) {
    // A writer outside the tree, as a pointer handler or a sync feed would be.
    registry.set(nodeAtom('n0'), { ...registry.get(nodeAtom('n0')), x: frame });
    yield* TestHost.settle;
  }
  const listeners = ids.filter(
    (id) => (registry.getNodes().get(nodeAtom(id))?.listeners.size ?? 0) > 0,
  ).length;
  return { mount, drag: ms(draggedAt), ...counts, listeners };
}).pipe(
  Effect.scoped,
  Effect.provide(TestHost.layer()),
  Effect.provide(Layer.succeed(AtomRegistry.AtomRegistry, registry)),
);

const report = (name: string, result: Readonly<Record<string, number>>) =>
  console.log(
    name.padEnd(18),
    Object.entries(result)
      .map(([key, value]) => `${key}=${value}`)
      .join('  '),
  );

const median = (values: ReadonlyArray<number>): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1]!;
};
console.log(
  `bun ${process.execArgv.join(' ')}; ${NODES} nodes, ${FRAMES} drag frames on one node; 1 warm-up + 7 rounds`,
);
const variants = [
  ['one Model (h.lazy on node body)', () => Effect.runPromise(pressed(Graph))],
  ['one Model, whole node h.lazy', () => Effect.runPromise(pressed(MemoGraph))],
  ['one Atom per node', () => Effect.runPromise(oneAtomEach)],
] as const;
const samples = variants.map(() => [] as Array<Readonly<Record<string, number>>>);
for (let round = 0; round <= 7; round += 1) {
  for (let index = 0; index < variants.length; index += 1) {
    const result = await variants[index]![1]();
    if (round > 0) samples[index]!.push(result);
  }
}
console.table(
  variants.map(([name], index) => {
    const runs = samples[index]!;
    const last = runs[runs.length - 1]!;
    const drags = runs.map((run) => run.drag!);
    return {
      variant: name,
      rootViews: last.app,
      wrapperBuilds: last.wrapper,
      bodyBuilds: last.body,
      nodeViews: last.node,
      medianDragMs100Frames: median(drags),
      minDragMs: Math.min(...drags),
      maxDragMs: Math.max(...drags),
      medianMsPerFrame: Math.round((median(drags) / FRAMES) * 100) / 100,
      medianMountMs: median(runs.map((run) => run.mount!)),
    };
  }),
);
void report;
