// A node drag through `updateEditor` and `graphSurface`, the path Teams uses, on the
// 1,000-node qualification graph and Effect UI's test host.
// Run from the repository root: COUNT=1000 CULL=1 bun experiments/zloz-node-memo/surface.ts
import { Html } from '@effect/ui/html';
import { TestHost } from '@effect/ui/testing';
import { Effect, Schema } from 'effect';

import { nativeQualificationFixture } from '../../apps/zloz-demo/src/qualification/fixture';
import { BrowserInput } from '../../packages/foldkit-zloz/src/browser-input';
import { graphSurface } from '../../packages/foldkit-zloz/src/effect-ui';
import {
  createEditor,
  updateEditor,
  type EditorState,
} from '../../packages/foldkit-zloz/src/index';

const FRAMES = Number(process.env.FRAMES ?? 50);
const COUNT = process.env.COUNT === '100' ? 100 : 1000;
const CULL = process.env.CULL === '1';
// The editor is held as it is, out of a structural schema: only `createEditor` and
// `updateEditor` below write it.
const Editor = Schema.declare(
  (value): value is EditorState => typeof value === 'object' && value !== null,
);
const Canvas = Html.component({
  name: 'Canvas',
  model: Editor,
  message: BrowserInput,
}).make({
  init: () => createEditor(nativeQualificationFixture(COUNT, false).graph),
  update: ($, event) => updateEditor($.model, event),
  view: (h, model) =>
    graphSurface(h, model, {
      id: 'canvas',
      label: 'Canvas',
      onInput: (event) => event,
      viewportCulling: CULL,
      resizeHandles: true,
    }),
});

// oxlint-disable-next-line linteffect/no-effect-wrapper-alias -- One measured run.
const dragged = Effect.gen(function* () {
  yield* TestHost.mount(Canvas, {});
  yield* TestHost.settle;
  const { host } = yield* TestHost.TestHost;
  const surface = host.mounts().find((entry) => entry.mount.name === 'ZlozSurfaceInput');
  if (!surface) return yield* Effect.die('no surface input mount');
  // Culling needs the surface's size, which a browser reports after mount.
  surface.answer({ type: 'SurfaceMeasured', size: { width: 1440, height: 900 } });
  surface.answer({ type: 'NodeDragStarted', id: 'n1', pointer: 1, point: { x: 300, y: 60 } });
  yield* TestHost.settle;
  const from = performance.now();
  for (let frame = 1; frame <= FRAMES; frame += 1) {
    surface.answer({ type: 'PointerMoved', pointer: 1, point: { x: 300 + frame, y: 60 } });
    yield* TestHost.settle;
  }
  return Math.round(((performance.now() - from) / FRAMES) * 100) / 100;
}).pipe(Effect.scoped, Effect.provide(TestHost.layer()));

console.log({ nodes: COUNT, culling: CULL, msPerFrame: await Effect.runPromise(dragged) });
