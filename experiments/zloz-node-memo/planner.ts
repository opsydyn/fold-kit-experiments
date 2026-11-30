// The group workbench's reducer and transient graph alone, from source, with no view.
// Run from the repository root: COUNT=1000 FRAMES=10 bun experiments/zloz-node-memo/planner.ts
import { nativeQualificationFixture } from '../../apps/zloz-demo/src/qualification/fixture';
import {
  createGroupWorkbenchV3,
  groupWorkbenchGraphV3,
  updateGroupWorkbenchV3,
} from '../../packages/foldkit-zloz/src/index';

const COUNT = process.env.COUNT === '1000' ? 1000 : 100;
const FRAMES = Number(process.env.FRAMES ?? 10);
const policy = {};
const started = updateGroupWorkbenchV3(
  createGroupWorkbenchV3(nativeQualificationFixture(COUNT, false), { sessionId: 'planner' }),
  { type: 'NodeDragStarted', id: 'n1', pointer: 1, point: { x: 300, y: 60 } },
  policy,
);
function measured() {
  let model = started;
  let update = 0;
  let view = 0;
  for (let frame = 1; frame <= FRAMES; frame += 1) {
    const a = performance.now();
    model = updateGroupWorkbenchV3(
      model,
      { type: 'PointerMoved', pointer: 1, point: { x: 300 + frame * 20, y: 60 } },
      policy,
    );
    const b = performance.now();
    groupWorkbenchGraphV3(model, policy);
    update += b - a;
    view += performance.now() - b;
  }
  return {
    nodes: COUNT,
    gesture: model.gesture.type,
    updateMs: Math.round((update / FRAMES) * 10) / 10,
    transientGraphMs: Math.round((view / FRAMES) * 10) / 10,
  };
}
console.log(measured());
