// Cost of the Teams board's assessment inspector (apps/zloz-team/src/editor/assessment.ts
// `view`, called unmemoised from main.ts:3710) when nothing it shows has changed.
// It builds one <option> per relationship on every board render.
//   MODE=plain|lazy|empty NODES=1000 bun --conditions=production teams-assessment-panel-cost.ts  (one mode per process: settle time grows with what the host holds)
// Median of 5 runs of 200 renders after a 50-render warm-up, test host.
// VARIANT/CONTROL: the same call behind h.lazy with a stable string key and the values it
// reads as arguments, which must cost close to an empty render.
import { Effect, Schema } from 'effect';
import { Html } from 'effect/ui/html';
import { TestHost } from 'effect/ui/testing';

import * as Assessment from '../../../../../apps/zloz-team/src/editor/assessment';
import { init, Message, update } from '../../../../../apps/zloz-team/src/editor/main';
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
const toParent = (message: any) => Message.GotAssessmentMessage({ room: live.room, message });
const panel = (
  h: Html.H<any>,
  _key: 'assessment',
  model: typeof live.assessment,
  room: typeof live.room,
  frame: typeof live.session.confirmed,
  editable: boolean,
  graphPending: boolean,
) =>
  h.div.children(
    Assessment.view(
      model as any,
      { room, frame, editable, graphPending } as any,
      h as any,
      toParent,
    ) as any,
  );
const Tick = Schema.Struct({ _tag: Schema.Literal('Tick') });
let options = 0;
const make = (mode: 'plain' | 'lazy' | 'empty') =>
  Html.component({
    name: 'AssessmentCost',
    model: Schema.Number,
    message: Schema.Union([Tick, Message]) as any,
  }).make({
    init: () => 0,
    update: ($: any) => $.model + 1,
    view: (h: any) =>
      h.div.children(
        mode === 'empty'
          ? []
          : mode === 'lazy'
            ? h.lazy(
                panel,
                'assessment',
                live.assessment,
                live.room,
                live.session.confirmed,
                true,
                false,
              )
            : panel(
                h,
                'assessment',
                live.assessment,
                live.room,
                live.session.confirmed,
                true,
                false,
              ),
      ),
  } as any);
const program = Effect.gen(function* () {
  const { host } = yield* TestHost.TestHost;
  for (const mode of [(process.env.MODE ?? 'plain') as 'empty' | 'plain' | 'lazy']) {
    host.clearOperations();
    const root: any = yield* TestHost.mount(make(mode) as any, {});
    yield* TestHost.settle;
    options = host.operations().filter((op: string) => op.includes('option')).length;
    const tick = Effect.gen(function* () {
      root.send({ _tag: 'Tick' });
      yield* TestHost.settle;
    });
    for (let i = 0; i < 50; i += 1) yield* tick;
    const runs: Array<number> = [];
    for (let run = 0; run < 5; run += 1) {
      const t = performance.now();
      for (let i = 0; i < 200; i += 1) yield* tick;
      runs.push((performance.now() - t) / 200);
    }
    console.log(
      `${mode}: ${Math.round(median(runs) * 1000) / 1000} ms/render (edges ${edges.length}, <option> elements created at mount ${options})`,
    );
  }
});
await Effect.runPromise(
  program.pipe(Effect.scoped, Effect.provide(TestHost.layer())) as Effect.Effect<void>,
);
