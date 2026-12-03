// charts-1 check: does the group workbench's plan cache (packages/foldkit-zloz/src/group-workbench-v3.ts
// gesturePlan/samePolicy, lines 258-275) miss when the host builds its policy functions per call,
// as apps/zloz-demo/src/group-workbench/main.ts policy(state) does when state.locked?
// Counts calls of the policy's canMoveNode in the VIEW-side call (groupWorkbenchGraphV3) after the
// reducer already planned the same gesture, and times that call.
//   COUNT=100 bun --conditions=production charts1-group-plan-cache-policy-identity.ts
// Variants: empty {} (CONTROL: cache must hit, 0 calls, ~0 ms) / stable functions (must hit) /
// fresh closures per call (the demo's locked path).
// Timing: median of 5 runs of FRAMES frames after one warm-up run.
import { nativeQualificationFixture } from '../../../../../apps/zloz-demo/src/qualification/fixture';
import {
  createGroupWorkbenchV3,
  groupWorkbenchGraphV3,
  updateGroupWorkbenchV3,
} from '../../../../../packages/foldkit-zloz/src/index';

const COUNT = process.env.COUNT === '1000' ? 1000 : 100;
const FRAMES = Number(process.env.FRAMES ?? 10);
let calls = 0;
const fresh = () => ({
  canMoveNode: () => {
    calls += 1;
    return null;
  },
  canEditPort: () => null,
  canReconnect: () => null,
});
const stable = fresh();
const variants: Record<string, () => any> = {
  'empty {} (control)': () => ({}),
  'stable functions': () => stable,
  'fresh closures per call (demo locked path)': fresh,
};
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
for (const [name, policy] of Object.entries(variants)) {
  const run = () => {
    let model = updateGroupWorkbenchV3(
      createGroupWorkbenchV3(nativeQualificationFixture(COUNT, false), { sessionId: 'planner' }),
      { type: 'NodeDragStarted', id: 'n1', pointer: 1, point: { x: 300, y: 60 } },
      policy(),
    );
    let update = 0;
    let view = 0;
    let updateCalls = 0;
    let viewCalls = 0;
    for (let frame = 1; frame <= FRAMES; frame += 1) {
      calls = 0;
      const a = performance.now();
      model = updateGroupWorkbenchV3(
        model,
        { type: 'PointerMoved', pointer: 1, point: { x: 300 + frame * 20, y: 60 } },
        policy(),
      );
      const b = performance.now();
      updateCalls += calls;
      calls = 0;
      groupWorkbenchGraphV3(model, policy());
      view += performance.now() - b;
      viewCalls += calls;
      update += b - a;
    }
    return {
      gesture: model.gesture.type,
      update: update / FRAMES,
      view: view / FRAMES,
      updateCalls: updateCalls / FRAMES,
      viewCalls: viewCalls / FRAMES,
    };
  };
  run();
  const runs = Array.from({ length: 5 }, run);
  console.log(name, {
    nodes: COUNT,
    gesture: runs[0]!.gesture,
    canMoveNodeCallsPerFrame_update: runs[0]!.updateCalls,
    canMoveNodeCallsPerFrame_view: runs[0]!.viewCalls,
    updateMsMedian: Math.round(median(runs.map((r) => r.update)) * 100) / 100,
    viewTransientGraphMsMedian: Math.round(median(runs.map((r) => r.view)) * 100) / 100,
  });
}
