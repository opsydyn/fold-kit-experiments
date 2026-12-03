// Probe 9 (timing, secondary to the counts): what one frame costs the renderer when one of
// 1,000 rows changes, for each way of structuring the rows. The frame is driven with
// root.send (or registry.set) followed by a synchronous drain of the test scheduler, so the
// number excludes TestHost.settle's macrotask wait and its walk over every node
// (TestHost.ts:1088-1111), which dominate probe 8.
//   bun p9-render-cost-per-strategy.ts
//   bun --conditions=production p9-render-cost-per-strategy.ts
// Each run = 300 frames. 2 warm-up runs, then 9 measured runs per variant, interleaved;
// the median run is reported, as microseconds per frame. Shared 4-core machine, bun --smol.
import { Effect, Layer, Schema } from 'effect';
import { Atom, AtomRegistry } from 'effect/reactivity';
import { Component, UiAtom, UiSchema, View } from 'effect/ui';
import { TestHost } from 'effect/ui/testing';

import { median } from './harness';

const N = 1_000;
const FRAMES = 300;
const ids = Array.from({ length: N }, (_, index) => `n${index}`);
const Node = Schema.Struct({ id: Schema.String, x: Schema.Number, label: Schema.String });
type Node = typeof Node.Type;
type Graph = Readonly<Record<string, Node>>;
const initial = (): Graph =>
  Object.fromEntries(ids.map((id, index) => [id, { id, x: index, label: `node ${index}` }]));
const Moved = UiSchema.TaggedEnum({ Moved: { x: Schema.Number } });
const moved = (graph: Graph, x: number): Graph => ({ ...graph, n0: { ...graph.n0!, x } });

const counts = { root: 0, rowBuilt: 0, rowView: 0 };
const reset = () => {
  counts.root = 0;
  counts.rowBuilt = 0;
  counts.rowView = 0;
};

const rowNode = <M>(h: View.H<M>, node: Node) => {
  counts.rowBuilt += 1;
  return h
    .el('div')
    .key(node.id)
    .attr('data-x', String(node.x))
    .children(h.el('span').children(node.label));
};

const model = { model: Schema.Record(Schema.String, Node), message: Moved } as const;

// A: every row built and patched on every frame.
const Plain = Component.define({ name: 'Plain', ...model }).make({
  init: initial,
  update: ($, { x }) => moved($.model, x),
  view: (h, graph) => {
    counts.root += 1;
    return h.el(
      'div',
      ids.map((id) => rowNode(h, graph[id]!)),
    );
  },
});

// B: the whole row behind h.lazy, keyed by its record.
const Lazy = Component.define({ name: 'Lazy', ...model }).make({
  init: initial,
  update: ($, { x }) => moved($.model, x),
  view: (h, graph) => {
    counts.root += 1;
    return h.el(
      'div',
      ids.map((id) => h.lazy(rowNode, graph[id]!)),
    );
  },
});

// A2: the row's wrapper element built every frame, its body behind h.lazy (the shape the
// repository's spike calls "One Model").
const bodyNode = <M>(h: View.H<M>, label: string) => {
  counts.rowBuilt += 1;
  return h.el('span').children(label);
};
const LazyBody = Component.define({ name: 'LazyBody', ...model }).make({
  init: initial,
  update: ($, { x }) => moved($.model, x),
  view: (h, graph) => {
    counts.root += 1;
    return h.el(
      'div',
      ids.map((id) => {
        const node = graph[id]!;
        return h
          .el('div')
          .key(id)
          .attr('data-x', String(node.x))
          .children(h.lazy(bodyNode, node.label));
      }),
    );
  },
});

// Floors, to split B's time. Same Model and update as A and B.
// E1: all rows are one node object built once: one identity check per frame.
// E2: the rows are 1,000 node objects built once: 1,000 identity checks per frame, no h.lazy.
const staticRows: ReadonlyArray<View.Node<never>> = ids.map((id, index) =>
  View.build(new View.ContainerBuilder<never>('div').key(id).attr('data-x', String(index)), [
    View.build(new View.ContainerBuilder<never>('span'), [`node ${index}`]),
  ]),
);
const staticBlock = View.build(new View.ContainerBuilder<never>('section'), staticRows);
const FloorOne = Component.define({ name: 'FloorOne', ...model }).make({
  init: initial,
  update: ($, { x }) => moved($.model, x),
  view: (h, graph) => {
    counts.root += 1;
    return h.el('div').attr('data-x', String(graph.n0!.x)).children(staticBlock);
  },
});
const FloorMany = Component.define({ name: 'FloorMany', ...model }).make({
  init: initial,
  update: ($, { x }) => moved($.model, x),
  view: (h, graph) => {
    counts.root += 1;
    return h.el('div').attr('data-x', String(graph.n0!.x)).children(staticRows);
  },
});

// C: a component per row, given its record as props by the parent.
const Row = Component.define({
  name: 'Row',
  props: Schema.Struct({ node: Node }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    counts.rowView += 1;
    const node = h.props.node;
    return h.el('div').attr('data-x', String(node.x)).children(h.el('span').children(node.label));
  },
});
const Components = Component.define({ name: 'Components', ...model }).make({
  init: initial,
  update: ($, { x }) => moved($.model, x),
  view: (h, graph) => {
    counts.root += 1;
    return h.el(
      'div',
      ids.map((id) => Row(h, { key: id, props: { node: graph[id]! } })),
    );
  },
});

// D: a component per row that reads its own member of an Atom family; no parent render.
const nodeAtom = Atom.family((id: string) =>
  Atom.make<Node>({ id, x: Number(id.slice(1)), label: `node ${id.slice(1)}` }).pipe(
    Atom.keepAlive,
  ),
);
const Nodes = UiAtom.family(nodeAtom, { name: 'Node', schema: Node });
const AtomRow = Component.define({
  name: 'AtomRow',
  props: Schema.Struct({ id: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
  reads: { node: { owner: Nodes, select: (_model, props) => props.id } },
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    counts.rowView += 1;
    const node = h.reads.node;
    return h.el('div').attr('data-x', String(node.x)).children(h.el('span').children(node.label));
  },
});
const Atoms = Component.define({ name: 'Atoms', model: Schema.Null, message: Schema.Never }).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    counts.root += 1;
    return h.el(
      'div',
      ids.map((id) => AtomRow(h, { key: id, props: { id } })),
    );
  },
});

const registry = AtomRegistry.make();
const provide = <A>(body: Effect.Effect<A, unknown, any>) =>
  Effect.runPromise(
    (body as Effect.Effect<A, unknown, never>).pipe(
      Effect.scoped,
      Effect.provide(TestHost.layer()),
      Effect.provide(Layer.succeed(AtomRegistry.AtomRegistry, registry)),
    ) as Effect.Effect<A>,
  );

interface Sample {
  readonly usPerFrame: number;
  readonly root: number;
  readonly rowBuilt: number;
  readonly rowView: number;
  readonly hostOps: number;
}

let base = 0;
const framed = (component: any, frame: (root: any, x: number) => void) =>
  provide(
    Effect.gen(function* () {
      const root = yield* TestHost.mount(component, {});
      yield* TestHost.settle;
      const testHost = yield* TestHost.TestHost;
      reset();
      testHost.host.clearOperations();
      base += FRAMES + 10;
      const from = performance.now();
      for (let index = 1; index <= FRAMES; index += 1) {
        frame(root, base + index);
        testHost.drain(testHost.budget);
      }
      const elapsed = performance.now() - from;
      return {
        usPerFrame: (elapsed / FRAMES) * 1000,
        root: counts.root,
        rowBuilt: counts.rowBuilt,
        rowView: counts.rowView,
        hostOps: testHost.host.operations().length,
      } satisfies Sample;
    }),
  );

const viaModel = (root: any, x: number) => root.send(Moved.Moved({ x }));
const viaAtom = (_root: unknown, x: number) =>
  registry.set(nodeAtom('n0'), { ...registry.get(nodeAtom('n0')), x });

const variants = [
  ['A plain rows, no memo', () => framed(Plain, viaModel)],
  ['A2 wrapper rebuilt, body behind h.lazy', () => framed(LazyBody, viaModel)],
  ['B rows behind h.lazy', () => framed(Lazy, viaModel)],
  ['C component per row, props from parent', () => framed(Components, viaModel)],
  ['D component per row, Atom family', () => framed(Atoms, viaAtom)],
  ['E1 floor: rows are one cached node', () => framed(FloorOne, viaModel)],
  ['E2 floor: rows are 1,000 cached nodes', () => framed(FloorMany, viaModel)],
] as const;

const WARMUP = 2;
const RUNS = 9;
const samples = variants.map(() => [] as Array<Sample>);
for (let run = 0; run < WARMUP + RUNS; run += 1) {
  for (let index = 0; index < variants.length; index += 1) {
    const sample = await variants[index]![1]();
    if (run >= WARMUP) samples[index]!.push(sample);
  }
}
console.log(
  `bun ${process.execArgv.join(' ')}; ${N} rows, ${FRAMES} frames per run, ${WARMUP} warm-up + ${RUNS} measured runs`,
);
console.table(
  variants.map(([name], index) => {
    const runs = samples[index]!;
    const times = runs.map((run) => run.usPerFrame);
    const last = runs[runs.length - 1]!;
    return {
      variant: name,
      rootViewsPerFrame: last.root / FRAMES,
      rowsBuiltPerFrame: last.rowBuilt / FRAMES,
      rowViewsPerFrame: last.rowView / FRAMES,
      hostOpsPerFrame: last.hostOps / FRAMES,
      medianUsPerFrame: Math.round(median(times)),
      minUs: Math.round(Math.min(...times)),
      maxUs: Math.round(Math.max(...times)),
    };
  }),
);
