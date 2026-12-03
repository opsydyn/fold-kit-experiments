// Probe 10: the real Zloz surface (packages/foldkit-zloz/src/effect-ui.ts `graphSurface`,
// driven through `updateEditor`, the path experiments/zloz-node-memo/surface.ts uses), on
// the 1,000-node qualification graph. One node is dragged. Counted per pointer frame:
//  - h.lazy calls made by the view, and how many of them missed (rebuilt their node),
//  - the reason for each miss, classified as upstream's Scene.expectLazyReused does
//    (node_modules/effect/src/ui/internal/scene.ts:815-843),
//  - host operations.
// The miss hook is dev-only (View.ts:2168, 2276), so this runs on the default build:
//   COUNT=1000 CULL=0 bun p10-zloz-surface-lazy-misses.ts
//   COUNT=1000 CULL=1 bun p10-zloz-surface-lazy-misses.ts
// Nothing in the repository is written: its sources are imported by absolute path.
import { Effect, Schema } from 'effect';
import { View } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { TestHost } from 'effect/ui/testing';

import { nativeQualificationFixture } from '../../../../../apps/zloz-demo/src/qualification/fixture';
import { BrowserInput } from '../../../../../packages/foldkit-zloz/src/browser-input';
import { graphSurface } from '../../../../../packages/foldkit-zloz/src/effect-ui';
import {
  createEditor,
  updateEditor,
  type EditorState,
} from '../../../../../packages/foldkit-zloz/src/index';
import { tally } from './harness';

const FRAMES = Number(process.env.FRAMES ?? 20);
const COUNT = process.env.COUNT === '100' ? 100 : 1000;
const CULL = process.env.CULL === '1';

const stats = {
  views: 0,
  lazyCalls: 0,
  misses: 0,
  reasons: new Map<string, number>(),
  byFn: new Map<string, number>(),
  // Of the view value: element nodes that are new objects (the patch visits each), element
  // nodes reached that are the same object as last render (the patch returns at once and
  // does not descend), and all element nodes in the tree.
  newElements: 0,
  reusedSubtrees: 0,
  totalElements: 0,
};
let lastTree: View.Node<any, any> | undefined;
const size = (node: View.Node<any, any>): number => {
  if (node._tag !== 'Element') return 0;
  let total = 1;
  for (const child of node.children) total += size(child);
  return total;
};
// Pairs children by position, which holds while the drag changes no order.
const compare = (node: View.Node<any, any>, was: View.Node<any, any> | undefined): void => {
  if (node._tag !== 'Element') return;
  if (node === was) {
    stats.reusedSubtrees += 1;
    return;
  }
  stats.newElements += 1;
  const before = was?._tag === 'Element' ? was.children : undefined;
  for (let index = 0; index < node.children.length; index += 1) {
    compare(node.children[index]!, before?.[index]);
  }
};
const reset = () => {
  stats.views = 0;
  stats.lazyCalls = 0;
  stats.misses = 0;
  stats.newElements = 0;
  stats.reusedSubtrees = 0;
  stats.totalElements = 0;
  stats.reasons = new Map();
  stats.byFn = new Map();
};
const fnName = (fn: Function): string => fn.name || '<anonymous>';
// The same classification as scene.ts:815-843.
const classify = (
  entry: { fn: Function; args: ReadonlyArray<unknown>; round: number } | undefined,
  round: number,
  fn: Function,
  args: ReadonlyArray<unknown>,
): string => {
  const name = fnName(fn);
  if (entry === undefined) return `${name}: no entry for first argument`;
  if (entry.round === round)
    return `${name}: first argument shared with an earlier call (${fnName(entry.fn)})`;
  if (entry.fn !== fn) return `${name}: function changed`;
  const changed: Array<number> = [];
  const length = Math.max(entry.args.length, args.length);
  for (let i = 0; i < length; i += 1) {
    if (i >= entry.args.length || i >= args.length || args[i] !== entry.args[i]) changed.push(i);
  }
  return `${name}: argument(s) ${changed.join(', ')} changed`;
};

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
  view: (h, model) => {
    stats.views += 1;
    // Count every h.lazy call this render makes.
    const helper = h as any;
    const lazy = helper.lazy;
    helper.lazy = function (this: unknown, ...args: Array<unknown>) {
      stats.lazyCalls += 1;
      return lazy.apply(this, args);
    };
    // Hook the misses, once the instance's store exists (after the first render).
    const lazies = helper.store?.lazy;
    if (lazies !== undefined && lazies.missed === undefined) {
      lazies.missed = (entry: any, fn: Function, args: ReadonlyArray<unknown>) => {
        stats.misses += 1;
        const reason = classify(entry, lazies.round, fn, args);
        stats.reasons.set(reason, (stats.reasons.get(reason) ?? 0) + 1);
        stats.byFn.set(fnName(fn), (stats.byFn.get(fnName(fn)) ?? 0) + 1);
      };
    }
    const tree = View.toNode(
      graphSurface(h, model, {
        id: 'canvas',
        label: 'Canvas',
        onInput: (event) => event,
        viewportCulling: CULL,
        resizeHandles: true,
      }),
    );
    compare(tree, lastTree);
    stats.totalElements += size(tree);
    lastTree = tree;
    return tree;
  },
});

const program = Effect.gen(function* () {
  yield* TestHost.mount(Canvas, {});
  yield* TestHost.settle;
  const { host } = yield* TestHost.TestHost;
  const mountOps = tally(host.operations());
  const surface = host.mounts().find((entry) => entry.mount.name === 'ZlozSurfaceInput');
  if (!surface) return yield* Effect.die('no surface input mount');
  const mountLazyCalls = stats.lazyCalls;
  surface.answer({ type: 'SurfaceMeasured', size: { width: 1440, height: 900 } });
  yield* TestHost.settle;

  // Control: a render that changes nothing the nodes read should miss (nearly) nothing.
  // Two pointer moves with no gesture in progress.
  reset();
  host.clearOperations();
  surface.answer({ type: 'PointerMoved', pointer: 9, point: { x: 10, y: 10 } });
  yield* TestHost.settle;
  const idle = {
    views: stats.views,
    lazyCalls: stats.lazyCalls,
    misses: stats.misses,
    ops: host.operations().length,
    reasons: [...stats.reasons],
  };

  // Control for the miss hook: starting the drag selects n1, so the lazy calls that take
  // `selected` for n1 must miss.
  reset();
  host.clearOperations();
  surface.answer({ type: 'NodeDragStarted', id: 'n1', pointer: 1, point: { x: 300, y: 60 } });
  yield* TestHost.settle;
  const started = {
    views: stats.views,
    lazyCalls: stats.lazyCalls,
    misses: stats.misses,
    ops: host.operations().length,
    newElements: stats.newElements,
    reasons: [...stats.reasons].map(([reason, count]) => `${reason} x${count}`).join('; '),
  };
  reset();
  host.clearOperations();
  for (let frame = 1; frame <= FRAMES; frame += 1) {
    surface.answer({ type: 'PointerMoved', pointer: 1, point: { x: 300 + frame, y: 60 } });
    yield* TestHost.settle;
  }
  const ops = tally(host.operations());
  console.log({
    nodes: COUNT,
    culling: CULL,
    frames: FRAMES,
    mount: {
      hostOps: mountOps.total,
      creates: mountOps.create,
      lazyCallsOnFirstRender: mountLazyCalls,
    },
    idlePointerMove: idle,
    controlDragStartSelectsN1: started,
    drag: {
      viewsPerFrame: stats.views / FRAMES,
      lazyCallsPerFrame: stats.lazyCalls / FRAMES,
      lazyMissesPerFrame: stats.misses / FRAMES,
      lazyHitsPerFrame: (stats.lazyCalls - stats.misses) / FRAMES,
      hostOpsPerFrame: ops.total / FRAMES,
      attrOpsPerFrame: ops.attr / FRAMES,
      createsPerFrame: ops.create / FRAMES,
      elementsInViewTree: stats.totalElements / FRAMES,
      newElementObjectsPerFrame: stats.newElements / FRAMES,
      subtreesReusedByIdentityPerFrame: stats.reusedSubtrees / FRAMES,
    },
  });
  console.log('misses per frame by function:');
  console.table([...stats.byFn].map(([fn, count]) => ({ fn, missesPerFrame: count / FRAMES })));
  console.log('misses per frame by reason:');
  console.table(
    [...stats.reasons]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([reason, count]) => ({ reason, missesPerFrame: count / FRAMES })),
  );
});

await Effect.runPromise(
  program.pipe(Effect.scoped, Effect.provide(TestHost.layer())) as Effect.Effect<void>,
);
