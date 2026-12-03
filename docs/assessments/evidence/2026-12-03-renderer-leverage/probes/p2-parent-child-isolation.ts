// Probe 2: parent and child isolation.
//  (a) a child's own Model changes: does the parent's view run? do siblings' views run?
//  (b) the parent's Model changes without changing the child's props: does the child's view run?
//  (c) an update that returns the SAME Model reference: does that instance's view run?
//  (d) an update that returns a NEW but structurally equal Model: does its view run?
//  (e) a child that takes a slot: parent re-renders with new slot content: does the child's view run?
//  (f) a child event mapped by onEmit to a parent message: the parent runs (control for the upward path).
//  (g, h) several messages before one flush: how many view calls?
// Run: bun p2-parent-child-isolation.ts
import { Effect, Schema } from 'effect';
import { Component, UiSchema } from 'effect/ui';
import { Locator, TestHost } from 'effect/ui/testing';

import { fmt, run, tally } from './harness';

const counts = { parent: 0, childA: 0, childB: 0, frame: 0, grand: 0 };
const reset = () => {
  for (const key of Object.keys(counts) as Array<keyof typeof counts>) counts[key] = 0;
};

const Grand = Component.define({
  name: 'Grand',
  props: Schema.Struct({ id: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    counts.grand += 1;
    return h.el('i').children(`grand-${h.props.id}`);
  },
});

const ChildMessage = UiSchema.TaggedEnum({
  Clicked: {},
  ClickedNoop: {},
  ClickedEqual: {},
  ClickedEmit: {},
});
const ChildEvent = UiSchema.TaggedEnum({ Pinged: {} });
const Child = Component.define({
  name: 'Child',
  props: Schema.Struct({ id: Schema.String }),
  model: Schema.Struct({ n: Schema.Number }),
  message: ChildMessage,
  events: ChildEvent,
}).make({
  init: () => ({ n: 0 }),
  update: {
    Clicked: ($) => ({ n: $.model.n + 1 }),
    // Same reference back.
    ClickedNoop: ($) => $.model,
    // A new object with the same contents.
    ClickedEqual: ($) => ({ n: $.model.n }),
    ClickedEmit: ($) => $.emit(ChildEvent.Pinged()),
  },
  view: (h, model) => {
    if (h.props.id === 'A') counts.childA += 1;
    else counts.childB += 1;
    const id = h.props.id;
    return h.el(
      'section',
      h.el('button').on('click', ChildMessage.Clicked()).children(`inc-${id}`),
      h.el('button').on('click', ChildMessage.ClickedNoop()).children(`noop-${id}`),
      h.el('button').on('click', ChildMessage.ClickedEqual()).children(`equal-${id}`),
      h.el('button').on('click', ChildMessage.ClickedEmit()).children(`emit-${id}`),
      h.el('b').children(`${id}=${model.n}`),
      Grand(h, { props: { id } }),
    );
  },
});

// A child that owns a frame and places a slot.
const Frame = Component.define({
  name: 'Frame',
  model: Schema.Null,
  message: Schema.Never,
  slots: ['body'],
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    counts.frame += 1;
    return h.el('aside', h.slots.body);
  },
});

const ParentMessage = UiSchema.TaggedEnum({ Bumped: {}, PingedChild: {} });
const Parent = Component.define({
  name: 'Parent',
  model: Schema.Struct({ tick: Schema.Number, pings: Schema.Number }),
  message: ParentMessage,
}).make({
  init: () => ({ tick: 0, pings: 0 }),
  update: {
    Bumped: ($) => ({ ...$.model, tick: $.model.tick + 1 }),
    PingedChild: ($) => ({ ...$.model, pings: $.model.pings + 1 }),
  },
  view: (h, model) => {
    counts.parent += 1;
    return h.el(
      'div',
      h.el('p').children(`tick=${model.tick} pings=${model.pings}`),
      Child(h, {
        key: 'A',
        props: { id: 'A' },
        onEmit: { Pinged: () => ParentMessage.PingedChild() },
      }),
      Child(h, {
        key: 'B',
        props: { id: 'B' },
        onEmit: { Pinged: () => ParentMessage.PingedChild() },
      }),
      // New slot content every parent render: the text changes with tick.
      Frame(h, { slots: { body: h.el('em').children(`slot tick=${model.tick}`) } }),
    );
  },
});

const program = Effect.gen(function* () {
  const root = yield* TestHost.mount(Parent, {});
  yield* TestHost.settle;
  const { host } = yield* TestHost.TestHost;
  console.log('mount:', JSON.stringify(counts));
  const rows: Array<Record<string, unknown>> = [];
  const step = (name: string, act: () => void) =>
    Effect.gen(function* () {
      reset();
      host.clearOperations();
      act();
      yield* TestHost.settle;
      rows.push({
        step: name,
        ...counts,
        hostOps: fmt(tally(host.operations())),
        text: root.text().slice(0, 60),
      });
    });
  const click = (label: string) => () => {
    Locator.fire(root.get(Locator.text(label)), 'click');
  };

  yield* step('(a) child A own model changes', click('inc-A'));
  yield* step('(b) parent model changes, child props same', () =>
    root.send(ParentMessage.Bumped()),
  );
  yield* step('(c) child A update returns same model ref', click('noop-A'));
  yield* step('(d) child A update returns new equal model', click('equal-A'));
  yield* step('(f) child A emits -> parent message', click('emit-A'));
  yield* step('(g) three parent messages before one flush', () => {
    root.send(ParentMessage.Bumped());
    root.send(ParentMessage.Bumped());
    root.send(ParentMessage.Bumped());
  });
  yield* step('(h) three child A clicks before one flush', () => {
    click('inc-A')();
    click('inc-A')();
    click('inc-A')();
  });
  console.table(rows);
  console.log(
    'note (e): step (b) is also the slot case: Frame got new slot content (see text op) and frame count shows whether its view ran.',
  );
});

await run(program);
