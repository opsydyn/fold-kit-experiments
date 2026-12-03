// Probe 1: when does a child component's view run because of the props its parent passes?
// Every scenario re-renders the parent (its Model's `tick` changes) and passes the child
// props built a different way. Counted: child view calls, parent view calls, host operations.
// Run: bun p1-child-props-equality.ts
import { Data, Effect, Schema } from 'effect';
import { Component, UiSchema } from 'effect/ui';
import { TestHost } from 'effect/ui/testing';

import { fmt, run, tally } from './harness';

const counts = { parent: 0, child: 0 };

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
    return h.el('span').children(String(h.props.label));
  },
});

const Mode = Schema.Literals([
  'sameRef',
  'newEqualFlat',
  'newEqualNested',
  'newEqualArray',
  'newEqualDeep3',
  'fieldDiffers',
  'nestedFieldDiffers',
  'newFunctionField',
  'sameFunctionField',
  'newClassInstanceEqualFields',
  'newDataClassEqual',
  'newMapEqual',
  'extraKey',
]);
type Mode = typeof Mode.Type;

const Message = UiSchema.TaggedEnum({ Rendered: { mode: Mode } });

const CONST_PROPS = { label: 'a', n: 1, pos: { x: 1, y: 2 }, items: [1, 2, 3] };
const stableFn = () => 1;
class Plain {
  constructor(
    readonly x: number,
    readonly y: number,
  ) {}
}
class Point extends Data.Class<{ readonly x: number; readonly y: number }> {}

const propsFor = (mode: Mode, tick: number): unknown => {
  switch (mode) {
    case 'sameRef':
      return CONST_PROPS;
    case 'newEqualFlat':
      return { label: 'a', n: 1 };
    case 'newEqualNested':
      return { label: 'a', pos: { x: 1, y: 2 } };
    case 'newEqualArray':
      return { label: 'a', items: [1, 2, 3] };
    case 'newEqualDeep3':
      return { label: 'a', graph: { nodes: { n0: { pos: { x: 1, y: 2 }, tags: ['a', 'b'] } } } };
    case 'fieldDiffers':
      return { label: `a${tick}`, n: 1 };
    case 'nestedFieldDiffers':
      return { label: 'a', pos: { x: tick, y: 2 } };
    case 'newFunctionField':
      return { label: 'a', onPick: () => 1 };
    case 'sameFunctionField':
      return { label: 'a', onPick: stableFn };
    case 'newClassInstanceEqualFields':
      return { label: 'a', pos: new Plain(1, 2) };
    case 'newDataClassEqual':
      return { label: 'a', pos: new Point({ x: 1, y: 2 }) };
    case 'newMapEqual':
      return { label: 'a', byId: new Map([['n0', { x: 1 }]]) };
    case 'extraKey':
      return tick % 2 === 0 ? { label: 'a' } : { label: 'a', extra: undefined };
  }
};

const Parent = Component.define({
  name: 'Parent',
  model: Schema.Struct({ tick: Schema.Number, mode: Mode }),
  message: Message,
}).make({
  init: () => ({ tick: 0, mode: 'sameRef' as Mode }),
  update: ($, { mode }) => ({ tick: $.model.tick + 1, mode }),
  view: (h, model) => {
    counts.parent += 1;
    return h.el('div', Child(h, { props: propsFor(model.mode, model.tick) as never }));
  },
});

const program = Effect.gen(function* () {
  const root = yield* TestHost.mount(Parent, {});
  yield* TestHost.settle;
  const { host } = yield* TestHost.TestHost;
  console.log(`mount: parent views=${counts.parent} child views=${counts.child}`);

  const rows: Array<Record<string, unknown>> = [];
  const RENDERS = 5;
  for (const mode of Mode.literals) {
    // One priming render so the measured renders compare this mode against itself.
    root.send(Message.Rendered({ mode }));
    yield* TestHost.settle;
    counts.parent = 0;
    counts.child = 0;
    host.clearOperations();
    for (let i = 0; i < RENDERS; i += 1) {
      root.send(Message.Rendered({ mode }));
      yield* TestHost.settle;
    }
    rows.push({
      mode,
      parentViews: counts.parent,
      childViews: counts.child,
      hostOps: fmt(tally(host.operations())),
    });
  }
  console.log(`after ${RENDERS} parent re-renders per mode (after one priming render):`);
  console.table(rows);
});

await run(program);
