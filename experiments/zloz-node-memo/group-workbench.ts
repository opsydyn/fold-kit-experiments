// A node drag on the qualification route's own component, which uses the group
// workbench: its planner runs on every pointer move and again on every render.
// Run from the repository root: COUNT=1000 FRAMES=2 bun experiments/zloz-node-memo/group-workbench.ts
import { TestHost } from '@effect/ui/testing';
import { Effect } from 'effect';

import Qualification from '../../apps/zloz-demo/src/qualification/main';

const FRAMES = Number(process.env.FRAMES ?? 5);
const ms = (from: number) => Math.round((performance.now() - from) * 10) / 10;

// oxlint-disable-next-line linteffect/no-effect-wrapper-alias -- Each run mounts afresh.
const dragged = (count: 100 | 1000, nested: boolean) =>
  Effect.gen(function* () {
    const mountedAt = performance.now();
    yield* TestHost.mount(Qualification, { count, nested });
    yield* TestHost.settle;
    const mount = ms(mountedAt);
    const { host } = yield* TestHost.TestHost;
    const surface = host.mounts().find((entry) => entry.mount.name === 'ZlozSurfaceInput');
    if (!surface) return yield* Effect.die('no surface input mount');
    surface.answer({
      type: 'NodeDragStarted',
      id: 'n1',
      pointer: 1,
      point: { x: 300, y: 60 },
    });
    yield* TestHost.settle;
    host.clearOperations();
    const draggedAt = performance.now();
    for (let frame = 1; frame <= FRAMES; frame += 1) {
      surface.answer({ type: 'PointerMoved', pointer: 1, point: { x: 300 + frame, y: 60 } });
      yield* TestHost.settle;
    }
    const drag = ms(draggedAt);
    return {
      mount,
      drag,
      perFrame: Math.round((drag / FRAMES) * 100) / 100,
      operations: host.operations().length,
    };
  }).pipe(Effect.scoped, Effect.provide(TestHost.layer()));

const COUNT = process.env.COUNT === '1000' ? 1000 : 100;
console.log(COUNT, await Effect.runPromise(dragged(COUNT, false)));
