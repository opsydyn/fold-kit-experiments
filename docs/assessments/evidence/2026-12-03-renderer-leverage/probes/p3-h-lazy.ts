// Probe 3: h.lazy. 1,000 rows, each built by `row`. Counted per parent re-render:
//  - calls of the row function,
//  - reads of `.children` on the row nodes (root element and inner span) by the runtime: the
//    instrument for "did the patch walk this subtree". patchElement reads view.children
//    (kernel.ts:1868); an early return on node identity (kernel.ts:1675) reads none,
//  - host operations.
// The dev build walks every view tree after each render to check child paths
// (kernel.ts:994-997, paths.ts:160-180), which also reads `.children`. Run both ways:
//   bun p3-h-lazy.ts
//   bun --conditions=production p3-h-lazy.ts
import { Effect, Schema } from 'effect';
import { Component, UiSchema, View } from 'effect/ui';
import { TestHost } from 'effect/ui/testing';

import { fmt, run, tally } from './harness';

const N = 1_000;
const Item = Schema.Struct({ id: Schema.String, label: Schema.String });
type Item = typeof Item.Type;

const counts = { rowCalls: 0, childrenReads: 0, cell: 0 };
const reset = () => {
  counts.rowCalls = 0;
  counts.childrenReads = 0;
  counts.cell = 0;
};

// Replaces `children` with a getter that counts reads and returns the same array.
const watched = <N extends View.Node<any, any>>(node: N): N => {
  if (node._tag !== 'Element') return node;
  const kids = node.children;
  Object.defineProperty(node, 'children', {
    configurable: true,
    enumerable: true,
    get: () => {
      counts.childrenReads += 1;
      return kids;
    },
  });
  return node;
};

const row = <M>(h: View.H<M>, item: Item, selected: boolean): View.Node<M> => {
  counts.rowCalls += 1;
  const span = watched(View.toNode(h.el('span').children(item.label)));
  return watched(
    View.toNode(h.el('li').key(item.id).attr('data-selected', String(selected)).children(span)),
  );
};
// Same, with a first argument every row shares.
const rowShared = <M>(h: View.H<M>, _config: object, item: Item, selected: boolean) =>
  row(h, item, selected);

const Cell = Component.define({
  name: 'Cell',
  props: Schema.Struct({ label: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    counts.cell += 1;
    return h.el('span').children(h.props.label);
  },
});
const rowWithChild = <M>(h: View.H<M>, item: Item, selected: boolean): View.Node<M> => {
  counts.rowCalls += 1;
  return watched(
    View.toNode(
      h
        .el('li')
        .key(item.id)
        .attr('data-selected', String(selected))
        .children(Cell(h, { key: item.id, props: { label: item.label } })),
    ),
  ) as View.Node<M>;
};

const Mode = Schema.Literals([
  'plain',
  'lazy',
  'lazyInlineFn',
  'lazySharedFirstArg',
  'lazyWithChild',
]);
type Mode = typeof Mode.Type;
const CONFIG = { dense: true };

const Message = UiSchema.TaggedEnum({
  Bumped: {},
  Recreated: {},
  OneChanged: {},
  Selected: { index: Schema.Number },
});

const list = (mode: Mode) =>
  Component.define({
    name: 'List',
    model: Schema.Struct({
      tick: Schema.Number,
      items: Schema.Array(Item),
      selected: Schema.Number,
    }),
    message: Message,
  }).make({
    init: () => ({
      tick: 0,
      items: Array.from({ length: N }, (_, index) => ({ id: `i${index}`, label: `row ${index}` })),
      selected: 0,
    }),
    update: {
      // Same array, same item objects: every lazy argument is identical by reference.
      Bumped: ($) => ({ ...$.model, tick: $.model.tick + 1 }),
      // Every item a new object with equal contents.
      Recreated: ($) => ({ ...$.model, items: $.model.items.map((item) => ({ ...item })) }),
      // One item replaced by a changed one, the rest kept by reference.
      OneChanged: ($) => ({
        ...$.model,
        items: $.model.items.map((item, index) =>
          index === 5 ? { ...item, label: `${item.label}!` } : item,
        ),
      }),
      Selected: ($, { index }) => ({ ...$.model, selected: index }),
    },
    view: (h, model) =>
      h.el(
        'ul',
        model.items.map((item, index) => {
          const selected = index === model.selected;
          switch (mode) {
            case 'plain':
              return row(h, item, selected);
            case 'lazy':
              return h.lazy(row, item, selected);
            case 'lazyInlineFn':
              return h.lazy(
                (hh: View.H<any>, it: Item, sel: boolean) => row(hh, it, sel),
                item,
                selected,
              );
            case 'lazySharedFirstArg':
              return h.lazy(rowShared, CONFIG, item, selected);
            case 'lazyWithChild':
              return h.lazy(rowWithChild, item, selected);
          }
        }),
      ),
  });

const measure = (mode: Mode) =>
  Effect.gen(function* () {
    reset();
    const root = yield* TestHost.mount(list(mode), {});
    yield* TestHost.settle;
    const { host } = yield* TestHost.TestHost;
    const rows: Array<Record<string, unknown>> = [
      { mode, step: 'mount', ...counts, hostOps: fmt(tally(host.operations())) },
    ];
    const step = (name: string, message: typeof Message.Type) =>
      Effect.gen(function* () {
        reset();
        host.clearOperations();
        root.send(message);
        yield* TestHost.settle;
        rows.push({ mode, step: name, ...counts, hostOps: fmt(tally(host.operations())) });
      });
    yield* step('same refs (Bumped)', Message.Bumped());
    yield* step('new equal objects (Recreated)', Message.Recreated());
    yield* step('same refs again (Bumped)', Message.Bumped());
    yield* step('one item changed', Message.OneChanged());
    yield* step('selection 0 -> 7 (boolean arg flips on 2 rows)', Message.Selected({ index: 7 }));
    return rows;
  });

console.log(`bun ${process.execArgv.join(' ') || '(default conditions: dev build)'}; ${N} rows`);
for (const mode of Mode.literals) {
  console.table(await run(measure(mode)));
}
