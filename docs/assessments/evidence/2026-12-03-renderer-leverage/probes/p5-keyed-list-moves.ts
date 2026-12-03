// Probe 5: keyed list moves. A list of 1,000 keyed children. How many physical node moves
// (host insertBefore calls, recorded by the test host as "insert ...") does each reorder cost?
// Variants: keyed elements, keyed elements through h.lazy, keyed child components, and
// unkeyed elements for contrast. Each step starts again from the identity order.
// Run: bun p5-keyed-list-moves.ts   (counts are the same under --conditions=production)
import { Effect, Schema } from 'effect';
import { Component, UiSchema, type View } from 'effect/ui';
import { TestHost } from 'effect/ui/testing';

import { fmt, run, tally } from './harness';

const N = 1_000;
const identity = Array.from({ length: N }, (_, index) => `k${index}`);

const move = (order: ReadonlyArray<string>, from: number, to: number): Array<string> => {
  const next = [...order];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
};
// A fixed pseudo-random shuffle, so the run repeats.
const shuffled = (order: ReadonlyArray<string>, seed: number): Array<string> => {
  const next = [...order];
  let state = seed;
  for (let index = next.length - 1; index > 0; index -= 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const other = state % (index + 1);
    [next[index], next[other]] = [next[other]!, next[index]!];
  }
  return next;
};
// Longest increasing subsequence length of the new order's old indexes: n minus it is the
// fewest moves any algorithm can make.
const fewestMoves = (order: ReadonlyArray<string>): number => {
  const tails: Array<number> = [];
  for (const id of order) {
    const value = Number(id.slice(1));
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (tails[mid]! < value) low = mid + 1;
      else high = mid;
    }
    tails[low] = value;
  }
  return order.length - tails.length;
};

const counts = { rowView: 0, lazyRow: 0 };
const Message = UiSchema.TaggedEnum({ Ordered: { order: Schema.Array(Schema.String) } });

const Row = Component.define({
  name: 'Row',
  props: Schema.Struct({ id: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    counts.rowView += 1;
    return h.el('li').children(h.props.id);
  },
});
const lazyRow = <M>(h: View.H<M>, id: string) => {
  counts.lazyRow += 1;
  return h.el('li').key(id).children(id);
};

type Variant = 'keyedElements' | 'keyedLazyElements' | 'keyedComponents' | 'unkeyedElements';
const list = (variant: Variant) =>
  Component.define({
    name: 'List',
    model: Schema.Struct({ order: Schema.Array(Schema.String) }),
    message: Message,
  }).make({
    init: () => ({ order: identity }),
    update: ($, { order }) => ({ order }),
    view: (h, model) =>
      h.el(
        'ul',
        model.order.map((id) => {
          switch (variant) {
            case 'keyedElements':
              return h.el('li').key(id).children(id);
            case 'keyedLazyElements':
              return h.lazy(lazyRow, id);
            case 'keyedComponents':
              return Row(h, { key: id, props: { id } });
            case 'unkeyedElements':
              return h.el('li').children(id);
          }
        }),
      ),
  });

const steps: ReadonlyArray<readonly [string, ReadonlyArray<string>]> = [
  ['control: same order again', identity],
  ['move index 3 -> index 1', move(identity, 3, 1)],
  ['move index 1 -> index 3', move(identity, 1, 3)],
  ['move end -> start', move(identity, N - 1, 0)],
  ['move start -> end', move(identity, 0, N - 1)],
  [
    'swap first and last',
    (() => {
      const next = [...identity];
      [next[0], next[N - 1]] = [next[N - 1]!, next[0]!];
      return next;
    })(),
  ],
  ['reverse whole list', [...identity].reverse()],
  ['shuffle (seed 7)', shuffled(identity, 7)],
  ['remove index 500', identity.filter((_, index) => index !== 500)],
  ['insert new key at index 500', [...identity.slice(0, 500), 'k-new', ...identity.slice(500)]],
];

const measure = (variant: Variant) =>
  Effect.gen(function* () {
    const root = yield* TestHost.mount(list(variant), {});
    yield* TestHost.settle;
    const { host } = yield* TestHost.TestHost;
    const mounted = tally(host.operations());
    const rows: Array<Record<string, unknown>> = [
      {
        variant,
        step: 'mount',
        fewestPossible: '-',
        ...pick(mounted),
        rowViews: counts.rowView,
        lazyRowCalls: counts.lazyRow,
      },
    ];
    for (const [name, order] of steps) {
      // Back to the identity order first, unmeasured.
      root.send(Message.Ordered({ order: identity }));
      yield* TestHost.settle;
      host.clearOperations();
      counts.rowView = 0;
      counts.lazyRow = 0;
      root.send(Message.Ordered({ order }));
      yield* TestHost.settle;
      const ops = tally(host.operations());
      const first = root.container.children[0];
      const shown =
        first?._tag === 'Element'
          ? first.children
              .slice(0, 3)
              .map((node) => (node._tag === 'Element' ? (node.children[0] as any)?.text : '?'))
              .join(',')
          : '?';
      rows.push({
        variant,
        step: name,
        fewestPossible: order.length === N ? fewestMoves(order) : '-',
        ...pick(ops),
        rowViews: counts.rowView,
        lazyRowCalls: counts.lazyRow,
        firstThreeShown: shown,
      });
    }
    return rows;
  });

const pick = (ops: ReturnType<typeof tally>) => ({
  inserts: ops.insert,
  creates: ops.create,
  removes: ops.remove,
  texts: ops.text,
  totalOps: ops.total,
});

console.log(`bun ${process.execArgv.join(' ')}; ${N} children`);
for (const variant of [
  'keyedElements',
  'keyedLazyElements',
  'keyedComponents',
  'unkeyedElements',
] as const) {
  counts.rowView = 0;
  counts.lazyRow = 0;
  console.table(await run(measure(variant)));
}
void fmt;
