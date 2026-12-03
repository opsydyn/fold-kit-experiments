// Teams board (apps/zloz-team/src/editor/main.ts): the real `init`, `update` and `view`,
// mounted on the test host inside a one-component fixture, as test/view-work.test.ts does.
// Counted per render, for several kinds of message:
//  - view calls, h.lazy calls and misses (by function and reason, classified as upstream's
//    Scene.expectLazyReused does, node_modules/effect/src/ui/internal/scene.ts),
//  - element objects in the view value and how many are new, split by region:
//    the Zloz surface, the rest of .board-canvas, and everything outside it,
//  - host operations.
// The miss hook is dev-only (View.ts:2276), so run WITHOUT --conditions=production:
//   NODES=250 bun teams-board-lazy-and-rebuild-counts.ts
// CONTROL: a two-call component whose h.lazy calls share / do not share a first argument.
// Nothing in the repository is written; its sources are imported by absolute path.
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
import {
  createOperationDocument,
  decideOperation,
} from '../../../../../packages/foldkit-zloz/src/index';
import { tally } from './harness';

const NODES = Number(process.env.NODES ?? 250);
const FRAMES = Number(process.env.FRAMES ?? 20);
const ROLE = (process.env.ROLE ?? 'owner') as 'owner' | 'viewer';

type Region = 'surface' | 'canvasRest' | 'outside';
const fresh = () => ({
  views: 0,
  lazyCalls: 0,
  misses: 0,
  reasons: new Map<string, number>(),
  total: { surface: 0, canvasRest: 0, outside: 0 } as Record<Region, number>,
  created: { surface: 0, canvasRest: 0, outside: 0 } as Record<Region, number>,
});
let stats = fresh();
let lastTree: any;
const fnName = (fn: Function): string => fn.name || '<anonymous>';
const classify = (entry: any, round: number, fn: Function, args: ReadonlyArray<unknown>) => {
  const name = fnName(fn);
  const key = typeof args[0] === 'object' ? 'object' : JSON.stringify(args[0]);
  if (entry === undefined) return `${name}(${key}): no entry for first argument`;
  if (entry.round === round)
    return `${name}(${key}): first argument shared with earlier call ${fnName(entry.fn)}`;
  if (entry.fn !== fn) return `${name}(${key}): entry held by ${fnName(entry.fn)} last render`;
  const changed: Array<number> = [];
  const length = Math.max(entry.args.length, args.length);
  for (let i = 0; i < length; i += 1) if (args[i] !== entry.args[i]) changed.push(i);
  return `${name}: argument(s) ${changed.join(',')} changed`;
};
const classOf = (node: any): string => {
  const value = node.attrs?.class ?? node.attributes?.class ?? node.props?.class ?? '';
  return typeof value === 'string' ? value : '';
};
// Walks old and new trees together by child position. An element that is the same object as
// last render is skipped by the patch, so its subtree is counted as total only.
const size = (node: any): number => {
  if (node?._tag !== 'Element') return 0;
  let n = 1;
  for (const child of node.children) n += size(child);
  return n;
};
const walk = (node: any, was: any, region: Region): void => {
  if (node?._tag !== 'Element') return;
  if (node === was) {
    stats.total[region] += size(node);
    return;
  }
  stats.total[region] += 1;
  stats.created[region] += 1;
  const before = was?._tag === 'Element' ? was.children : undefined;
  const isCanvas = classOf(node).split(' ').includes('board-canvas');
  for (let index = 0; index < node.children.length; index += 1) {
    const next: Region = isCanvas ? (index === 0 ? 'surface' : 'canvasRest') : region;
    walk(node.children[index], before?.[index], next);
  }
};
const instrument = (h: any) => {
  if (!h.__counted) {
    const lazy = h.lazy;
    h.lazy = function (this: unknown, ...args: Array<unknown>) {
      stats.lazyCalls += 1;
      return lazy.apply(this, args);
    };
    h.__counted = true;
  }
  const lazies = h.store?.lazy;
  if (lazies !== undefined && lazies.__hooked === undefined) {
    lazies.__hooked = true;
    lazies.missed = (entry: any, fn: Function, args: ReadonlyArray<unknown>) => {
      stats.misses += 1;
      const reason = classify(entry, lazies.round, fn, args);
      stats.reasons.set(reason, (stats.reasons.get(reason) ?? 0) + 1);
    };
  }
};

// ---------- CONTROL ----------
const a = (h: Html.H<any>, flag: boolean) => h.button.children(`a ${flag}`);
const b = (h: Html.H<any>, flag: boolean) => h.button.children(`b ${flag}`);
const c = (h: Html.H<any>, _key: string, flag: boolean) => h.button.children(`c ${flag}`);
const Tick = Schema.Struct({ _tag: Schema.Literal('Tick') });
const control = (shared: boolean) =>
  Html.component({ name: 'Control', model: Schema.Number, message: Tick }).make({
    init: () => 0,
    update: ($) => $.model + 1,
    view: (h) => {
      stats.views += 1;
      instrument(h);
      return shared
        ? h.div.children(h.lazy(a, true), h.lazy(b, true))
        : h.div.children(h.lazy(c, 'a', true), h.lazy(c, 'b', true));
    },
  });

// ---------- BOARD ----------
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
  init({ teamId: 'team', diagramId: 'diagram', actorId: 'actor', role: ROLE, name: 'View' }).model,
  Message.SucceededIdentity({ generation: 'view-generation' }),
).model;
const frame0 = {
  target: started.room,
  sourceVersion: 0,
  document: createOperationDocument({ nodes, edges }),
  coverage: [],
};
const live = update(
  started,
  Message.ObservedFrame({ run: 0, room: started.room, frame: frame0 }),
).model;

const Opaque = Schema.declare(
  (value): value is Model => typeof value === 'object' && value !== null,
);
let current: Model = live;
const Board = Html.component({ name: 'TeamsBoardProbe', model: Opaque, message: Message }).make({
  init: () => live,
  update: ($, message) => {
    current = update($.model, message).model;
    return current;
  },
  view: (h, model) => {
    stats.views += 1;
    instrument(h);
    const tree = View.toNode(view(model, h as any).body as any) as any;
    walk(tree, lastTree, 'outside');
    lastTree = tree;
    return tree;
  },
});

const report = (label: string, events: number, ops: number) => {
  const per = (n: number) => Math.round((n / events) * 100) / 100;
  console.log(`\n== ${label} (${events} message(s))`);
  console.log({
    viewsPerMessage: per(stats.views),
    lazyCallsPerRender: per(stats.lazyCalls),
    lazyMissesPerRender: per(stats.misses),
    elementsInTree: {
      surface: per(stats.total.surface),
      canvasRest: per(stats.total.canvasRest),
      outside: per(stats.total.outside),
    },
    newElementObjectsPerRender: {
      surface: per(stats.created.surface),
      canvasRest: per(stats.created.canvasRest),
      outside: per(stats.created.outside),
    },
    hostOpsPerMessage: per(ops),
  });
  for (const [reason, count] of [...stats.reasons].sort((x, y) => y[1] - x[1]).slice(0, 14))
    console.log(`   miss x${per(count)}/render  ${reason}`);
};

const program = Effect.gen(function* () {
  const { host } = yield* TestHost.TestHost;
  // CONTROL
  for (const shared of [true, false]) {
    const root = yield* TestHost.mount(control(shared), {});
    yield* TestHost.settle;
    stats = fresh();
    for (let i = 0; i < 10; i += 1) {
      root.send({ _tag: 'Tick' });
      yield* TestHost.settle;
    }
    console.log(
      `CONTROL two h.lazy calls, first argument ${shared ? 'shared (true,true)' : "distinct ('a','b')"}: ` +
        `${stats.views} renders, ${stats.lazyCalls} calls, ${stats.misses} misses`,
      [...stats.reasons],
    );
  }

  lastTree = undefined;
  stats = fresh();
  const root = yield* TestHost.mount(Board, {});
  yield* TestHost.settle;
  console.log('\nfirst render', {
    nodes: NODES,
    edges: edges.length,
    role: ROLE,
    lazyCalls: stats.lazyCalls,
    total: stats.total,
  });
  console.log('mounts:', [...new Set(host.mounts().map((entry: any) => entry.mount.name))]);
  const send = (message: Message) =>
    Effect.gen(function* () {
      root.send(message);
      yield* TestHost.settle;
    });
  const input = (event: unknown) => send(Message.ObservedEditorInput({ event }));
  const scenario = (label: string, events: ReadonlyArray<Message>) =>
    Effect.gen(function* () {
      stats = fresh();
      host.clearOperations();
      for (const event of events) yield* send(event);
      report(label, events.length, tally(host.operations()).total);
    });
  yield* input({ type: 'SurfaceMeasured', size: { width: 1440, height: 900 } });
  yield* input({ type: 'PointerMoved', pointer: 9, point: { x: 5, y: 5 } });

  const frames = Array.from({ length: FRAMES }, (_, i) => i + 1);
  yield* scenario('ObservedTick (update returns the same Model)', [
    Message.ObservedTick({ room: current.room, pointer: null }),
  ]);
  yield* scenario(
    'ChangedLabel: Model changes, nothing visible reads it (baseline misses)',
    frames.map((i) => Message.ChangedLabel({ text: `draft ${i}` })),
  );
  yield* scenario(
    'hover: PointerMoved with no gesture',
    frames.map((i) =>
      Message.ObservedEditorInput({
        event: { type: 'PointerMoved', pointer: 9, point: { x: 10 + i, y: 10 } },
      }),
    ),
  );
  yield* scenario('NodeDragStarted n1 (selects it)', [
    Message.ObservedEditorInput({
      event: { type: 'NodeDragStarted', id: 'n1', pointer: 1, point: { x: 300, y: 60 } },
    }),
  ]);
  console.log(
    'gesture after drag start:',
    (current.editor as any).gesture?.type,
    'selected:',
    (current.editor as any).selectedNodes,
  );
  yield* scenario(
    'node drag: PointerMoved during node-drag',
    frames.map((i) =>
      Message.ObservedEditorInput({
        event: { type: 'PointerMoved', pointer: 1, point: { x: 300 + i, y: 60 } },
      }),
    ),
  );
  yield* scenario('PointerReleased (commits the move, edit pending)', [
    Message.ObservedEditorInput({
      event: { type: 'PointerReleased', pointer: 1, point: { x: 300 + FRAMES, y: 60 } },
    }),
  ]);
  console.log('pending after release:', current.session.pending?.status ?? null);

  // Remote changes land on a board with no local edit in flight: remount from `live`.
  const peer = (i: number) => ({
    connectionId: 'other-connection',
    actorId: 'other-actor',
    name: 'Peer',
    selection: [],
    cursor: { x: 20 + i, y: 30 },
    seenAt: i,
  });
  yield* scenario(
    'remote presence: SucceededPresence, peer cursor moved',
    frames.map((i) =>
      Message.SucceededPresence({ room: current.room, peers: [peer(i)], boardTitle: null }),
    ),
  );
  yield* scenario(
    'remote presence: SucceededPresence, identical peers (new array)',
    frames.map(() =>
      Message.SucceededPresence({ room: current.room, peers: [peer(FRAMES)], boardTitle: null }),
    ),
  );
});

await Effect.runPromise(
  program.pipe(Effect.scoped, Effect.provide(TestHost.layer())) as Effect.Effect<void>,
);
