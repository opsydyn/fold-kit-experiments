// Which elements OUTSIDE .board-canvas does the Teams board view rebuild on a hover pointer
// move? Tallies new element objects by (tag, class, id of nearest ancestor with an id).
//   NODES=1000 bun teams-board-outside-rebuild-breakdown.ts
// CONTROL: the total must equal the "outside" figure of teams-board-lazy-and-rebuild-counts.ts.
import { Effect, Schema } from 'effect';
import { View } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { TestHost } from 'effect/ui/testing';

import {
  init,
  Message,
  update,
  view,
  type Model,
} from '../../../../../apps/zloz-team/src/editor/main';
import { createOperationDocument } from '../../../../../packages/foldkit-zloz/src/index';

const NODES = Number(process.env.NODES ?? 250);
const nodes = Array.from({ length: NODES }, (_, index) => ({
  id: `n${index}`,
  label: `Node ${index}`,
  position: { x: (index % 10) * 180, y: Math.floor(index / 10) * 120 },
  size: { width: 150, height: 80 },
  ports: [
    { id: 'in', kind: 'input' as const, side: 'left' as const, offset: 0.5 },
    { id: 'out', kind: 'output' as const, side: 'right' as const, offset: 0.5 },
  ],
}));
const edges = Array.from({ length: NODES * 2 }, (_, index) => ({
  id: `e${index}`,
  source: { node: `n${index % NODES}`, port: 'out' },
  target: { node: `n${((index % NODES) + (index < NODES ? 1 : 10)) % NODES}`, port: 'in' },
}));
const started = update(
  init({ teamId: 'team', diagramId: 'diagram', actorId: 'actor', role: 'owner', name: 'View' })
    .model,
  Message.SucceededIdentity({ generation: 'view-generation' }),
).model;
const live = update(
  started,
  Message.ObservedFrame({
    run: 0,
    room: started.room,
    frame: {
      target: started.room,
      sourceVersion: 0,
      document: createOperationDocument({ nodes, edges }),
      coverage: [],
    },
  }),
).model;
let tallyOn = false;
let shape = '';
const counts = new Map<string, number>();
let total = 0;
let lastTree: any;
const attr = (node: any, name: string): string => {
  for (const bag of [node.attrs, node.attributes, node.props]) {
    const value = bag?.[name] ?? (bag instanceof Map ? bag.get(name) : undefined);
    if (typeof value === 'string') return value;
  }
  return '';
};
const walk = (node: any, was: any, owner: string, inCanvas: boolean): void => {
  if (node?._tag !== 'Element') return;
  if (node === was) return;
  if (!shape) shape = JSON.stringify(Object.keys(node));
  const cls = attr(node, 'class');
  const id = attr(node, 'id');
  const here = id ? `#${id}` : owner;
  if (cls.split(' ').includes('board-canvas')) inCanvas = true;
  if (tallyOn && !inCanvas) {
    total += 1;
    const key = `${here} > ${node.tag ?? node.name ?? node.type ?? '?'}${cls ? '.' + cls.split(' ')[0] : ''}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const before = was?._tag === 'Element' ? was.children : undefined;
  for (let i = 0; i < node.children.length; i += 1)
    walk(node.children[i], before?.[i], here, inCanvas);
};
const Opaque = Schema.declare(
  (value): value is Model => typeof value === 'object' && value !== null,
);
const Board = Html.component({ name: 'TeamsBoardBreakdown', model: Opaque, message: Message }).make(
  {
    init: () => live,
    update: ($, message) => update($.model, message).model,
    view: (h, model) => {
      const tree = View.toNode(view(model, h as any).body as any) as any;
      walk(tree, lastTree, '(root)', false);
      lastTree = tree;
      return tree;
    },
  },
);
const program = Effect.gen(function* () {
  const root = yield* TestHost.mount(Board, {});
  yield* TestHost.settle;
  const hover = (x: number) =>
    Effect.gen(function* () {
      root.send(
        Message.ObservedEditorInput({
          event: { type: 'PointerMoved', pointer: 9, point: { x, y: 10 } },
        }),
      );
      yield* TestHost.settle;
    });
  root.send(
    Message.ObservedEditorInput({
      event: { type: 'SurfaceMeasured', size: { width: 1440, height: 900 } },
    }),
  );
  yield* TestHost.settle;
  yield* hover(5);
  tallyOn = true;
  yield* hover(6);
  console.log('element node keys:', shape);
  console.log({ nodes: NODES, edges: edges.length, newElementObjectsOutsideCanvas: total });
  console.table(
    [...counts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([where, n]) => ({ where, newElements: n })),
  );
});
await Effect.runPromise(
  program.pipe(Effect.scoped, Effect.provide(TestHost.layer())) as Effect.Effect<void>,
);
