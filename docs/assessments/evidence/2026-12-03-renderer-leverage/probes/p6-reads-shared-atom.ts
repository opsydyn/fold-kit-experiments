// Probe 6: `reads` of a shared Atom. Tree: App > [Wrapper > ReaderA], ReaderB, Bystander.
// ReaderA and ReaderB list the Atom in `reads`; App, Wrapper and Bystander do not.
// ReaderA shows only field `a` of the Atom's value, ReaderB only field `b`.
// Counted: view calls per component after each write.
// Run: bun p6-reads-shared-atom.ts
import { Effect, Layer, Schema } from 'effect';
import { Atom, AtomRegistry } from 'effect/reactivity';
import { Component, UiAtom, UiSchema } from 'effect/ui';
import { Locator, TestHost } from 'effect/ui/testing';

import { fmt, tally } from './harness';

const Pair = Schema.Struct({ a: Schema.Number, b: Schema.Number });
const pairAtom = Atom.make<typeof Pair.Type>({ a: 0, b: 0 }).pipe(Atom.keepAlive);
const SharedPair = UiAtom.share(pairAtom, { name: 'SharedPair', schema: Pair });

// One Atom per id, for member isolation.
const memberAtom = Atom.family((id: string) => Atom.make(0).pipe(Atom.keepAlive));
const Members = UiAtom.family(memberAtom, { name: 'Member', schema: Schema.Number });

const counts = { app: 0, wrapper: 0, readerA: 0, readerB: 0, bystander: 0, memberX: 0, memberY: 0 };
const reset = () => {
  for (const key of Object.keys(counts) as Array<keyof typeof counts>) counts[key] = 0;
};

const ReaderMessage = UiSchema.TaggedEnum({ ClickedWrite: {} });
const ReaderA = Component.define({
  name: 'ReaderA',
  model: Schema.Null,
  message: ReaderMessage,
  reads: { pair: SharedPair },
}).make({
  init: () => null,
  // A write from inside the tree, as a silent Command.
  update: ($) => $.run(SharedPair.set({ ...$.reads.pair, a: $.reads.pair.a + 100 })),
  view: (h) => {
    counts.readerA += 1;
    return h.el('button').on('click', ReaderMessage.ClickedWrite()).children(`a=${h.reads.pair.a}`);
  },
});
const ReaderB = Component.define({
  name: 'ReaderB',
  model: Schema.Null,
  message: Schema.Never,
  reads: { pair: SharedPair },
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    counts.readerB += 1;
    return h.el('span').children(`b=${h.reads.pair.b}`);
  },
});
const Bystander = Component.define({
  name: 'Bystander',
  props: Schema.Struct({ tick: Schema.Number }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    counts.bystander += 1;
    return h.el('i').children(`bystander ${h.props.tick}`);
  },
});
const Wrapper = Component.define({
  name: 'Wrapper',
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    counts.wrapper += 1;
    return h.el('section', ReaderA(h, {}));
  },
});
const MemberView = Component.define({
  name: 'MemberView',
  props: Schema.Struct({ id: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
  reads: { value: { owner: Members, select: (_model, props) => props.id } },
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    if (h.props.id === 'x') counts.memberX += 1;
    else counts.memberY += 1;
    return h.el('em').children(`${h.props.id}=${h.reads.value}`);
  },
});

const AppMessage = UiSchema.TaggedEnum({ Bumped: {} });
const App = Component.define({
  name: 'App',
  model: Schema.Struct({ tick: Schema.Number }),
  message: AppMessage,
}).make({
  init: () => ({ tick: 0 }),
  update: ($) => ({ tick: $.model.tick + 1 }),
  view: (h, model) => {
    counts.app += 1;
    return h.el(
      'div',
      Wrapper(h, {}),
      ReaderB(h, {}),
      Bystander(h, { props: { tick: model.tick } }),
      MemberView(h, { key: 'x', props: { id: 'x' } }),
      MemberView(h, { key: 'y', props: { id: 'y' } }),
    );
  },
});

const registry = AtomRegistry.make();

const program = Effect.gen(function* () {
  const root = yield* TestHost.mount(App, {});
  yield* TestHost.settle;
  const { host } = yield* TestHost.TestHost;
  const rows: Array<Record<string, unknown>> = [
    { step: 'mount', ...counts, hostOps: fmt(tally(host.operations())) },
  ];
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
        text: root.text(),
      });
    });

  yield* step('control: App model changes (Bystander prop changes)', () =>
    root.send(AppMessage.Bumped()),
  );
  yield* step('atom set {a:1,b:0} from outside the tree', () =>
    registry.set(pairAtom, { a: 1, b: 0 }),
  );
  yield* step('atom set {a:1,b:5}: only b changes', () => registry.set(pairAtom, { a: 1, b: 5 }));
  yield* step('atom set new object, equal contents', () => registry.set(pairAtom, { a: 1, b: 5 }));
  yield* step('atom set the same object reference', () =>
    registry.set(pairAtom, registry.get(pairAtom)),
  );
  yield* step('3 writes before one settle', () => {
    registry.set(pairAtom, { a: 2, b: 5 });
    registry.set(pairAtom, { a: 3, b: 5 });
    registry.set(pairAtom, { a: 4, b: 5 });
  });
  yield* step('write from inside the tree (ReaderA click -> SharedPair.set)', () => {
    Locator.fire(root.get(Locator.tag('button')), 'click');
  });
  yield* step('family: set member x', () => registry.set(memberAtom('x'), 7));
  yield* step('family: set member y', () => registry.set(memberAtom('y'), 9));
  console.table(rows);
});

await Effect.runPromise(
  program.pipe(
    Effect.scoped,
    Effect.provide(TestHost.layer()),
    Effect.provide(Layer.succeed(AtomRegistry.AtomRegistry, registry)),
  ) as Effect.Effect<void>,
);
