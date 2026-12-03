// Probe 1b (timing, secondary): what the structural props comparison costs when a parent
// hands one child a 1,000-node graph. The child's view-call count is the primary result;
// the time per parent render shows what the comparison (equal.ts:15-31, Equal.ts:194-347)
// costs when it cannot stop at a reference.
//   bun --conditions=production p1b-props-equality-cost.ts
// Each run = 200 parent renders driven by root.send + a synchronous drain. 2 warm-up runs,
// then 9 measured runs per case, interleaved; the median is reported. Shared 4-core
// machine, bun --smol.
import { Effect, Schema } from 'effect';
import { Component, UiSchema } from 'effect/ui';
import { TestHost } from 'effect/ui/testing';

import { median, run } from './harness';

const N = 1_000;
const FRAMES = 200;
interface Node {
  readonly id: string;
  readonly position: { readonly x: number; readonly y: number };
  readonly size: { readonly width: number; readonly height: number };
  readonly label: string;
  readonly ports: ReadonlyArray<string>;
}
type Graph = Readonly<Record<string, Node>>;
const node = (index: number, x = index): Node => ({
  id: `n${index}`,
  position: { x, y: 0 },
  size: { width: 120, height: 60 },
  label: `node ${index}`,
  ports: ['in', 'out'],
});
const base: Graph = Object.fromEntries(
  Array.from({ length: N }, (_, index) => [`n${index}`, node(index)]),
);
const deepClone = (): Graph =>
  Object.fromEntries(Array.from({ length: N }, (_, index) => [`n${index}`, node(index)]));

const counts = { child: 0 };
const Child = Component.define({
  name: 'Child',
  props: Schema.Any,
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    counts.child += 1;
    return h.el('span').children(h.props.graph.n0.label);
  },
});

const Case = Schema.Literals([
  'same graph reference',
  'new record, same node references',
  'deep clone, equal',
  'first node moved (new record, other nodes kept)',
  'last node moved (new record, other nodes kept)',
]);
type Case = typeof Case.Type;
const Message = UiSchema.TaggedEnum({ Rendered: {} });

const graphFor = (which: Case, tick: number): Graph => {
  switch (which) {
    case 'same graph reference':
      return base;
    case 'new record, same node references':
      return { ...base };
    case 'deep clone, equal':
      return deepClone();
    case 'first node moved (new record, other nodes kept)':
      return { ...base, n0: node(0, tick) };
    case 'last node moved (new record, other nodes kept)':
      return { ...base, [`n${N - 1}`]: node(N - 1, tick) };
  }
};

const parent = (which: Case, withChild: boolean) =>
  Component.define({
    name: 'Parent',
    model: Schema.Struct({ tick: Schema.Number }),
    message: Message,
  }).make({
    init: () => ({ tick: 0 }),
    update: ($) => ({ tick: $.model.tick + 1 }),
    view: (h, model) => {
      // Built either way, so the floor pays for making the graph too.
      const graph = graphFor(which, model.tick);
      return h.el(
        'div',
        h.el('p').children(`tick ${model.tick}`),
        withChild ? Child(h, { props: { graph } }) : h.el('span').children(graph.n0!.label),
      );
    },
  });

const once = (which: Case, withChild: boolean) =>
  run(
    Effect.gen(function* () {
      const root = yield* TestHost.mount(parent(which, withChild), {});
      yield* TestHost.settle;
      const testHost = yield* TestHost.TestHost;
      counts.child = 0;
      const from = performance.now();
      for (let frame = 0; frame < FRAMES; frame += 1) {
        root.send(Message.Rendered());
        testHost.drain(testHost.budget);
      }
      return { us: ((performance.now() - from) / FRAMES) * 1000, childViews: counts.child };
    }),
  );

// For each case: the same view with the child (props compared) and without it (the graph
// is built the same way but handed to no child). The difference is the comparison, plus the
// child's view where it runs.
const WARMUP = 2;
const RUNS = 9;
const withChild = Case.literals.map(() => [] as Array<{ us: number; childViews: number }>);
const floor = Case.literals.map(() => [] as Array<{ us: number; childViews: number }>);
for (let round = 0; round < WARMUP + RUNS; round += 1) {
  for (let index = 0; index < Case.literals.length; index += 1) {
    const a = await once(Case.literals[index]!, true);
    const b = await once(Case.literals[index]!, false);
    if (round >= WARMUP) {
      withChild[index]!.push(a);
      floor[index]!.push(b);
    }
  }
}
console.log(
  `bun ${process.execArgv.join(' ')}; graph of ${N} nodes; ${FRAMES} parent renders per run; ${WARMUP} warm-up + ${RUNS} measured runs`,
);
console.table(
  Case.literals.map((which, index) => {
    const times = withChild[index]!.map((sample) => sample.us);
    const floors = floor[index]!.map((sample) => sample.us);
    return {
      case: which,
      childViewsPer200Renders: withChild[index]![RUNS - 1]!.childViews,
      medianUsWithChild: Math.round(median(times)),
      medianUsFloorNoChild: Math.round(median(floors)),
      differenceUs: Math.round(median(times) - median(floors)),
      minUsWithChild: Math.round(Math.min(...times)),
      maxUsWithChild: Math.round(Math.max(...times)),
    };
  }),
);
