// Teams board, real init/update/view (apps/zloz-team/src/editor/main.ts) on the test host.
// Wall time per message, PRODUCTION build:
//   NODES=250 bun --conditions=production teams-board-frame-timing.ts
// Each figure is the median of 5 runs of 100 messages, after a 40-message warm-up.
// CONTROL: ObservedTick, whose update returns the same Model, so nothing renders.
// Also reports which EditorState fields a hover pointer move changes.
import { Effect, Schema } from 'effect';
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
import { median } from './harness';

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
const Opaque = Schema.declare(
  (value): value is Model => typeof value === 'object' && value !== null,
);
let current: Model = live;
let views = 0;
let viewMs = 0;
let updateMs = 0;
const Board = Html.component({ name: 'TeamsBoardTiming', model: Opaque, message: Message }).make({
  init: () => live,
  update: ($, message) => {
    const t = performance.now();
    current = update($.model, message).model;
    updateMs += performance.now() - t;
    return current;
  },
  view: (h, model) => {
    views += 1;
    const t = performance.now();
    const body = view(model, h as any).body as any;
    viewMs += performance.now() - t;
    return body;
  },
});
const program = Effect.gen(function* () {
  const root = yield* TestHost.mount(Board, {});
  yield* TestHost.settle;
  const send = (message: Message) =>
    Effect.gen(function* () {
      root.send(message);
      yield* TestHost.settle;
    });
  yield* send(
    Message.ObservedEditorInput({
      event: { type: 'SurfaceMeasured', size: { width: 1440, height: 900 } },
    }),
  );
  let x = 10;
  const hover = () =>
    Message.ObservedEditorInput({
      event: { type: 'PointerMoved', pointer: 9, point: { x: (x += 1), y: 10 } },
    });
  // Which editor fields does a hover move change?
  yield* send(hover());
  const before = current.editor as Record<string, unknown>;
  const beforeModel = current as unknown as Record<string, unknown>;
  yield* send(hover());
  const after = current.editor as Record<string, unknown>;
  const afterModel = current as unknown as Record<string, unknown>;
  console.log(
    'hover move: EditorState fields changed (by ===):',
    Object.keys(after).filter((k) => after[k] !== before[k]),
  );
  console.log(
    'hover move: Model fields changed (by ===):',
    Object.keys(afterModel).filter((k) => afterModel[k] !== beforeModel[k]),
  );

  const measure = (label: string, make: () => Message) =>
    Effect.gen(function* () {
      for (let i = 0; i < 40; i += 1) yield* send(make());
      const total: Array<number> = [];
      const inView: Array<number> = [];
      const inUpdate: Array<number> = [];
      let rendered = 0;
      for (let run = 0; run < 5; run += 1) {
        views = 0;
        viewMs = 0;
        updateMs = 0;
        const t = performance.now();
        for (let i = 0; i < 100; i += 1) yield* send(make());
        total.push((performance.now() - t) / 100);
        inView.push(viewMs / 100);
        inUpdate.push(updateMs / 100);
        rendered = views / 100;
      }
      const r = (n: number) => Math.round(n * 1000) / 1000;
      console.log(
        `${label}: total ${r(median(total))} ms/message (update ${r(median(inUpdate))}, view build ${r(median(inView))}, ` +
          `rest=patch+scheduling ${r(median(total) - median(inView) - median(inUpdate))}); renders/message ${rendered}`,
      );
    });
  console.log({ nodes: NODES, edges: edges.length, build: process.env.NODE_ENV ?? 'see flag' });
  yield* measure('CONTROL ObservedTick (same Model, no render)', () =>
    Message.ObservedTick({ room: current.room, pointer: null }),
  );
  let n = 0;
  yield* measure('ChangedLabel (Model change the view does not show)', () =>
    Message.ChangedLabel({ text: `d${(n += 1)}` }),
  );
  yield* measure('hover PointerMoved (no gesture)', hover);
  yield* send(
    Message.ObservedEditorInput({
      event: { type: 'NodeDragStarted', id: 'n1', pointer: 1, point: { x: 300, y: 60 } },
    }),
  );
  let dx = 300;
  yield* measure('node drag PointerMoved', () =>
    Message.ObservedEditorInput({
      event: { type: 'PointerMoved', pointer: 1, point: { x: (dx += 1), y: 60 } },
    }),
  );
});
await Effect.runPromise(
  program.pipe(Effect.scoped, Effect.provide(TestHost.layer())) as Effect.Effect<void>,
);
