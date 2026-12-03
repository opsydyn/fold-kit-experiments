// Probe 4: same-node reuse. If a view returns the very same node object it returned last
// time for a subtree, is that subtree's patch skipped?
// Instruments:
//  - reads of `.children` on the subtree's nodes by the runtime (patchElement reads it,
//    kernel.ts:1868; the identity return at kernel.ts:1675 does not),
//  - a behavioural check: the cached node's children array is edited in place between
//    renders. A patch that walked it would write the new text to the host; a patch skipped
//    on identity leaves the host showing the old text.
// The dev build's child-path check reads `.children` too, so compare:
//   bun p4-same-node-reuse.ts
//   bun --conditions=production p4-same-node-reuse.ts
import { Effect, Schema } from 'effect';
import { Component, UiSchema, View } from 'effect/ui';
import { TestHost } from 'effect/ui/testing';

import { fmt, run, tally } from './harness';

const counts = { childrenReads: 0, propsReads: 0, view: 0 };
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
  // `props` is what the controlled-property restore reads on an identity hit
  // (kernel.ts:1771-1791): once per element on the first hit, then the record is `plain`.
  const props = node.props;
  Object.defineProperty(node, 'props', {
    configurable: true,
    enumerable: true,
    get: () => {
      counts.propsReads += 1;
      return props;
    },
  });
  return node;
};

const ROWS = 200;
// A subtree of 1 + ROWS * 2 elements. Every element's `children` is watched.
const subtree = (label: string): View.Element<never> => {
  const rows = Array.from({ length: ROWS }, (_, index) =>
    watched(
      View.build(new View.ContainerBuilder<never>('li').key(`r${index}`), [
        watched(View.build(new View.ContainerBuilder<never>('span'), [`${label} ${index}`])),
      ]),
    ),
  );
  return watched(View.build(new View.ContainerBuilder<never>('ul'), rows));
};

const Mode = Schema.Literals(['freshEachRender', 'sameNode', 'sameBuilder', 'sameNodeUsedTwice']);
type Mode = typeof Mode.Type;
const Message = UiSchema.TaggedEnum({ Bumped: {} });

const CACHED = subtree('cached');
// A builder kept at module level, not a node: each use builds a new root element.
const CACHED_BUILDER = new View.ContainerBuilder<never>('ul').children(
  ...Array.from({ length: ROWS }, (_, index) =>
    watched(
      View.build(new View.ContainerBuilder<never>('li').key(`r${index}`), [
        watched(View.build(new View.ContainerBuilder<never>('span'), [`builder ${index}`])),
      ]),
    ),
  ),
);

const app = (mode: Mode) =>
  Component.define({
    name: 'App',
    model: Schema.Struct({ tick: Schema.Number }),
    message: Message,
  }).make({
    init: () => ({ tick: 0 }),
    update: ($) => ({ tick: $.model.tick + 1 }),
    view: (h, model) => {
      counts.view += 1;
      const header = h.el('h1').children(`tick ${model.tick}`);
      switch (mode) {
        case 'freshEachRender':
          return h.el('div', header, subtree('cached'));
        case 'sameNode':
          return h.el('div', header, CACHED);
        case 'sameBuilder':
          return h.el('div', header, CACHED_BUILDER);
        case 'sameNodeUsedTwice':
          return h.el('div', header, h.el('section', CACHED), h.el('article', CACHED));
      }
    },
  });

const measure = (mode: Mode) =>
  Effect.gen(function* () {
    counts.childrenReads = 0;
    counts.propsReads = 0;
    counts.view = 0;
    const root = yield* TestHost.mount(app(mode), {});
    yield* TestHost.settle;
    const { host } = yield* TestHost.TestHost;
    const rows: Array<Record<string, unknown>> = [
      { mode, step: 'mount', ...counts, hostOps: fmt(tally(host.operations())) },
    ];
    for (let render = 1; render <= 3; render += 1) {
      counts.childrenReads = 0;
      counts.propsReads = 0;
      counts.view = 0;
      host.clearOperations();
      root.send(Message.Bumped());
      yield* TestHost.settle;
      rows.push({
        mode,
        step: `re-render ${render}`,
        ...counts,
        hostOps: fmt(tally(host.operations())),
      });
    }
    return { rows, root, host };
  });

console.log(
  `bun ${process.execArgv.join(' ') || '(default conditions: dev build)'}; subtree = ${1 + ROWS * 2} elements`,
);
for (const mode of Mode.literals) {
  const { rows } = await run(measure(mode));
  console.table(rows);
}

// Behavioural check, independent of the read counter.
const edited = Effect.gen(function* () {
  const leaf = View.build(new View.ContainerBuilder<never>('span'), ['old text']);
  const kids = leaf.children as Array<View.Node<never>>;
  const fresh = { on: false };
  const App = Component.define({
    name: 'Edited',
    model: Schema.Struct({ tick: Schema.Number }),
    message: Message,
  }).make({
    init: () => ({ tick: 0 }),
    update: ($) => ({ tick: $.model.tick + 1 }),
    view: (h, model) =>
      h.el(
        'div',
        h.el('h1').children(`tick ${model.tick}`),
        // Control: a new node object holding the edited children.
        fresh.on ? View.build(new View.ContainerBuilder<never>('span'), kids) : leaf,
      ),
  });
  const root = yield* TestHost.mount(App, {});
  yield* TestHost.settle;
  const { host } = yield* TestHost.TestHost;
  const before = root.text();
  // Edit the cached node's children in place: the view value now says "new text".
  kids[0] = View.text('new text');
  host.clearOperations();
  root.send(Message.Bumped());
  yield* TestHost.settle;
  const sameNode = { text: root.text(), ops: fmt(tally(host.operations())) };
  fresh.on = true;
  host.clearOperations();
  root.send(Message.Bumped());
  yield* TestHost.settle;
  const newNode = { text: root.text(), ops: fmt(tally(host.operations())) };
  return { before, sameNodeAfterInPlaceEdit: sameNode, controlNewNodeObject: newNode };
});
console.log('in-place edit of a reused node:');
console.log(await run(edited));
