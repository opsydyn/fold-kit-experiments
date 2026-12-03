// Probe 7: bound children (Component.child / Component.childMany, placed with h.children).
// Parent binds: `one` (Component.child), `many` at keys a and b (Component.childMany), and
// also writes an ordinary child `plain` in its view, as the control for losing a Model.
// Each child is the same Editor: props { name, title }, Model { draft }, a button that adds 1.
// Counted: view calls per editor, parent view calls, evaluations of `children`, host ops.
// Run: bun p7-bound-children.ts
import { Effect, Schema } from 'effect';
import { Component, UiSchema } from 'effect/ui';
import { Locator, TestHost } from 'effect/ui/testing';

import { fmt, run, tally } from './harness';

const counts: Record<string, number> = {
  parent: 0,
  childrenEvals: 0,
  one: 0,
  a: 0,
  b: 0,
  plain: 0,
  inits: 0,
};
const reset = () => {
  for (const key of Object.keys(counts)) counts[key] = 0;
};

const EditorMessage = UiSchema.TaggedEnum({ ClickedAdd: {} });
const Editor = Component.define({
  name: 'Editor',
  props: Schema.Struct({ name: Schema.String, title: Schema.String }),
  model: Schema.Struct({ draft: Schema.Number }),
  message: EditorMessage,
}).make({
  init: () => {
    counts.inits! += 1;
    return { draft: 0 };
  },
  update: ($) => ({ draft: $.model.draft + 1 }),
  view: (h, model) => {
    counts[h.props.name]! += 1;
    return h
      .el('button')
      .attr('data-name', h.props.name)
      .on('click', EditorMessage.ClickedAdd())
      .children(`[${h.props.name} ${h.props.title} draft=${model.draft}]`);
  },
});

const ParentMessage = UiSchema.TaggedEnum({
  Bumped: {},
  Toggled: {},
  Retitled: { title: Schema.String },
  Activated: { key: Schema.Literals(['a', 'b']) },
});
const Parent = Component.define({
  name: 'Parent',
  model: Schema.Struct({
    tick: Schema.Number,
    shown: Schema.Boolean,
    title: Schema.String,
    active: Schema.Literals(['a', 'b']),
  }),
  message: ParentMessage,
  children: ($) => {
    counts.childrenEvals! += 1;
    return {
      one: Component.child(Editor, { key: 'one', props: { name: 'one', title: $.model.title } }),
      many: Component.childMany(Editor, {
        keys: ['a', 'b'],
        props: (key) => ({ name: key, title: $.model.title }),
      }),
    };
  },
}).make({
  init: () => ({ tick: 0, shown: true, title: 't0', active: 'a' as const }),
  update: {
    Bumped: ($) => ({ ...$.model, tick: $.model.tick + 1 }),
    Toggled: ($) => ({ ...$.model, shown: !$.model.shown }),
    Retitled: ($, { title }) => ({ ...$.model, title }),
    Activated: ($, { key }) => ({ ...$.model, active: key }),
  },
  view: (h, model) => {
    counts.parent! += 1;
    return h.el(
      'div',
      h.el('p').children(`tick=${model.tick}`),
      model.shown && h.children.one(),
      h.children.many(model.active),
      // Control: an ordinary child, mounted only while the view writes it.
      model.shown && Editor(h, { key: 'plain', props: { name: 'plain', title: model.title } }),
    );
  },
});

const program = Effect.gen(function* () {
  const root = yield* TestHost.mount(Parent, {});
  yield* TestHost.settle;
  const { host } = yield* TestHost.TestHost;
  const rows: Array<Record<string, unknown>> = [
    { step: 'mount', ...counts, hostOps: fmt(tally(host.operations())), text: root.text() },
  ];
  const step = (name: string, act: () => void) =>
    Effect.gen(function* () {
      reset();
      host.clearOperations();
      act();
      yield* TestHost.settle;
      const ops = tally(host.operations());
      rows.push({
        step: name,
        ...counts,
        hostOps: `ops=${ops.total} c=${ops.create} i=${ops.insert} r=${ops.remove} t=${ops.text}`,
        text: root.text(),
      });
    });
  const click = (name: string) => () => {
    Locator.fire(root.get(Locator.attr('data-name', name)), 'click');
  };

  yield* step('1 parent Bumped (children given the same props)', () =>
    root.send(ParentMessage.Bumped()),
  );
  yield* step('2 control: parent Retitled t1 (props change)', () =>
    root.send(ParentMessage.Retitled({ title: 't1' })),
  );
  yield* step('3 click one (its own Model changes)', click('one'));
  yield* step('4 click plain', click('plain'));
  yield* step('5 click a', click('a'));
  yield* step('6 parent Toggled: one and plain leave the view', () =>
    root.send(ParentMessage.Toggled()),
  );
  yield* step('7 parent Bumped while one is unplaced', () => root.send(ParentMessage.Bumped()));
  yield* step('8 parent Retitled t2 while one is unplaced', () =>
    root.send(ParentMessage.Retitled({ title: 't2' })),
  );
  yield* step('9 parent Toggled: one and plain placed again', () =>
    root.send(ParentMessage.Toggled()),
  );
  yield* step('10 Activated b: a unplaced, b placed', () =>
    root.send(ParentMessage.Activated({ key: 'b' })),
  );
  yield* step('11 click b', click('b'));
  yield* step('12 Activated a: b unplaced, a placed again', () =>
    root.send(ParentMessage.Activated({ key: 'a' })),
  );
  console.table(rows);
  const log = root
    .log()
    .filter(
      (entry) =>
        entry._tag === 'Placed' ||
        entry._tag === 'Unplaced' ||
        entry._tag === 'Mounted' ||
        entry._tag === 'Unmounted',
    );
  console.log(
    'lifecycle log:',
    log.map((entry) => `${entry._tag} ${(entry as any).path}`).join(' | '),
  );
});

await run(program);
