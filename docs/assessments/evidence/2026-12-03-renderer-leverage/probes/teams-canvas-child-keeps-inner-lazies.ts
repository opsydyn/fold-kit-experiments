// Follow-up to teams-nested-lazy-sweep.ts. The reader INFERRED that a canvas CHILD COMPONENT
// (instead of one outer h.lazy) keeps its inner h.lazy entries while the parent re-renders
// without changing the child's props. This runs it (Effect UI 4.2.0, test host).
// Also: does a Teams-style hover move (new `editor` object, same graph reference, fresh empty
// past/future arrays: apps/zloz-team/src/editor/bridge.ts:98) skip the child through the
// structural props comparison?
//   bun --conditions=production teams-canvas-child-keeps-inner-lazies.ts
// Counted per message: parent view calls, child view calls, inner row function calls
// (a row call is an inner h.lazy miss).
// CONTROLS: 'Canvas' must re-run the child (1 child view) with 0 row calls;
//           the outer-h.lazy variant must show 100 row calls on the Canvas after Other.
import { Effect, Schema } from 'effect';
import { Html } from 'effect/ui/html';
import { TestHost } from 'effect/ui/testing';

const ROWS = 100;
const counts = { parent: 0, child: 0, rows: 0 };
const row = (h: Html.H<any>, key: string) => {
  counts.rows += 1;
  return h.li.children(key);
};
const panel = (h: Html.H<any>, _key: 'panel', version: number) =>
  h.ul
    .attr('data-version', String(version))
    .children(Array.from({ length: ROWS }, (_, i) => h.lazy(row, `row-${i}`)));
const Editor = Schema.Struct({
  version: Schema.Number,
  graph: Schema.Struct({ nodes: Schema.Array(Schema.Number) }),
  past: Schema.Array(Schema.Number),
  future: Schema.Array(Schema.Number),
});
const Canvas = Html.component({
  name: 'Canvas',
  props: Schema.Struct({ editor: Editor }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    counts.child += 1;
    return panel(h, 'panel', h.props.editor.version);
  },
});
const Msg = Schema.Union([
  Schema.Struct({ _tag: Schema.Literal('Other') }),
  Schema.Struct({ _tag: Schema.Literal('Hover') }),
  Schema.Struct({ _tag: Schema.Literal('Canvas') }),
]);
const graph = { nodes: Array.from({ length: 1000 }, (_, i) => i) };
const make = (variant: 'child' | 'outer-lazy') =>
  Html.component({
    name: 'Board',
    model: Schema.Struct({ editor: Editor, other: Schema.Number }),
    message: Msg,
  }).make({
    init: () => ({ editor: { version: 0, graph, past: [], future: [] }, other: 0 }),
    update: ($, message) =>
      message._tag === 'Other'
        ? { ...$.model, other: $.model.other + 1 }
        : message._tag === 'Hover'
          ? // What bridge.ts:98 does on an idle pointer move: same contents, new identity.
            { ...$.model, editor: { ...$.model.editor, past: [], future: [] } }
          : { ...$.model, editor: { ...$.model.editor, version: $.model.editor.version + 1 } },
    view: (h, model) => {
      counts.parent += 1;
      return h.div
        .attr('data-other', String(model.other))
        .children(
          variant === 'child'
            ? Canvas(h, { props: { editor: model.editor } })
            : h.lazy(panel, 'panel', model.editor.version),
        );
    },
  });
const program = Effect.gen(function* () {
  for (const variant of ['child', 'outer-lazy'] as const) {
    const root = yield* TestHost.mount(make(variant), {});
    yield* TestHost.settle;
    const log: Array<string> = [];
    for (const tag of ['Canvas', 'Canvas', 'Other', 'Canvas', 'Hover', 'Canvas'] as const) {
      counts.parent = 0;
      counts.child = 0;
      counts.rows = 0;
      root.send({ _tag: tag });
      yield* TestHost.settle;
      log.push(`${tag}: parent=${counts.parent} child=${counts.child} rowCalls=${counts.rows}`);
    }
    console.log(`${variant}:\n  ${log.join('\n  ')}`);
  }
});
await Effect.runPromise(
  program.pipe(Effect.scoped, Effect.provide(TestHost.layer())) as Effect.Effect<void>,
);
