// Checker copy of p11: adds VARIANT=edges-only (per-edge h.lazy WITHOUT the whole-node memo).
// Probe 11: where a real Zloz frame goes on Effect UI 4.2.0, split into
//   update  = time inside updateEditor (packages/foldkit-zloz/src/editor.ts), the domain step,
//   view    = time inside graphSurface + View.toNode, building the view tree,
//   rest    = frame total - update - view = renderer patch + dispatch + settle.
// Two controls calibrate `rest`: idle frames (update returns the same Model: no render at
// all) and frozen frames (the Model changes but the view returns last frame's node object,
// so the patch has nothing to do). patch = rest - rest(frozen).
//
// The surface is a COPY of packages/foldkit-zloz/src/effect-ui.ts (zloz-surface-variant.ts)
// whose only differences are two switches, both off for VARIANT=today:
//   VARIANT=whole        the whole node behind one h.lazy keyed on the node (zloz-nodes-variant.ts)
//   VARIANT=whole-edges  that, plus one h.lazy per edge
//   STABLE=0             pass a fresh options object each render, as hosts do today
//
// MODE=time  (use --conditions=production): medians of RUNS runs of FRAMES frames after WARM frames.
// MODE=count (dev build, for the lazy miss hook): exact counts per frame.
//   COUNT=1000 CULL=0 VARIANT=today MODE=time bun --conditions=production p11-zloz-frame-split.ts
import { Effect, Schema } from 'effect';
import { View } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { TestHost } from 'effect/ui/testing';

import { nativeQualificationFixture } from '../../../../../apps/zloz-demo/src/qualification/fixture';
import { BrowserInput } from '../../../../../packages/foldkit-zloz/src/browser-input';
import { presentVisibleGraph } from '../../../../../packages/foldkit-zloz/src/group-presentation';
import {
  createEditor,
  updateEditor,
  type EditorState,
} from '../../../../../packages/foldkit-zloz/src/index';
import { nodeConfig } from './zloz-nodes-variant';
import { graphSurface, surfaceConfig } from './zloz-surface-variant';

const env = process.env;
const COUNT = env.COUNT === '100' ? 100 : 1000;
const CULL = env.CULL === '1';
const NESTED = env.NESTED === '1';
const HEADER = env.HEADER === '1';
const EDGES = env.EDGES !== '0';
const STABLE = env.STABLE !== '0';
const VARIANT = env.VARIANT ?? 'today';
const MODE = env.MODE ?? 'time';
const RUNS = Number(env.RUNS ?? 5);
const FRAMES = Number(env.FRAMES ?? 30);
const WARM = Number(env.WARM ?? 15);
const DRAG_ID = env.DRAG_ID ?? 'n1';
const PRE_PAN_Y = Number(env.PRE_PAN_Y ?? 0);
nodeConfig.wholeNode = VARIANT === 'whole' || VARIANT === 'whole-edges';
surfaceConfig.edgeLazy = VARIANT === 'whole-edges' || VARIANT === 'edges-only';
// INDEXED=1: no memo, only a Map lookup for edge endpoints (an algorithmic control).
surfaceConfig.indexed = env.INDEXED === '1';

const median = (values: ReadonlyArray<number>) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
};
const round = (value: number) => Math.round(value * 1000) / 1000;

const acc = { update: 0, view: 0, views: 0 };
const counts = {
  lazyCalls: 0,
  misses: 0,
  byFn: new Map<string, number>(),
  reasons: new Map<string, number>(),
  newByKind: new Map<string, number>(),
  newElements: 0,
  totalElements: 0,
  nodesChanged: 0,
  edgesChanged: 0,
  portArraysChanged: 0,
  portsChanged: 0,
  presentedNodesChanged: 0,
  edgesArrayChanged: 0,
  nodesArrayChanged: 0,
  routesArrayChanged: 0,
};
const resetCounts = () => {
  for (const key of Object.keys(counts) as Array<keyof typeof counts>) {
    if (typeof counts[key] === 'number') (counts as any)[key] = 0;
    else (counts as any)[key] = new Map();
  }
};
const bump = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);

let lastTree: View.Node<any, any> | undefined;
let freeze = false;
const kindOf = (node: any): string => {
  const cls = String(node.attrs?.class ?? node.props?.class ?? node.props?.className ?? '');
  const key = node.elementKey ? String(node.elementKey).replace(/[:"\[\],]?n?e?\d+.*/, '') : '';
  return `${node.tag}${cls ? '.' + cls.split(' ')[0] : ''}${key && !cls ? '#' + key : ''}`;
};
const size = (node: View.Node<any, any>): number => {
  if (node._tag !== 'Element') return 0;
  let total = 1;
  for (const child of node.children) total += size(child);
  return total;
};
const compare = (node: View.Node<any, any>, was: View.Node<any, any> | undefined): void => {
  if (node._tag !== 'Element') return;
  if (node === was) return;
  counts.newElements += 1;
  bump(counts.newByKind, kindOf(node));
  const before = was?._tag === 'Element' ? was.children : undefined;
  for (let index = 0; index < node.children.length; index += 1) {
    compare(node.children[index]!, before?.[index]);
  }
};
// A structural signature of the rendered tree, to check a variant draws what today draws.
const signature = (node: View.Node<any, any>): number => {
  let hash = 0;
  const feed = (text: string) => {
    for (let i = 0; i < text.length; i += 1) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0;
  };
  const walk = (current: any) => {
    if (current._tag !== 'Element') {
      feed(current._tag + (typeof current.text === 'string' ? current.text : ''));
      return;
    }
    feed(
      current.tag +
        (current.elementKey ?? '') +
        JSON.stringify(current.attrs) +
        JSON.stringify(current.props),
    );
    for (const child of current.children) walk(child);
  };
  walk(node);
  return hash;
};
const identity = (before: EditorState, after: EditorState) => {
  if (before.graph.nodes !== after.graph.nodes) counts.nodesArrayChanged += 1;
  if (before.graph.edges !== after.graph.edges) counts.edgesArrayChanged += 1;
  if (before.routes !== after.routes) counts.routesArrayChanged += 1;
  const nodes = new Map(before.graph.nodes.map((node) => [node.id, node]));
  for (const node of after.graph.nodes) {
    const was = nodes.get(node.id);
    if (was !== node) counts.nodesChanged += 1;
    if (was?.ports !== node.ports) counts.portArraysChanged += 1;
    node.ports.forEach((port, index) => {
      if (was?.ports[index] !== port) counts.portsChanged += 1;
    });
  }
  const edges = new Map(before.graph.edges.map((edge) => [edge.id, edge]));
  for (const edge of after.graph.edges) if (edges.get(edge.id) !== edge) counts.edgesChanged += 1;
  const shown = new Map(presentVisibleGraph(before).nodes.map((node) => [node.id, node]));
  for (const node of presentVisibleGraph(after).nodes)
    if (shown.get(node.id) !== node) counts.presentedNodesChanged += 1;
};

const header = {
  id: 'heading',
  padding: { top: 8, right: 8, bottom: 8, left: 8 },
  gap: 8,
  size: { width: 200, height: 32 },
};
const headers = new Map<string, unknown>();
const headerFor = (id: string) =>
  headers.get(id) ?? (headers.set(id, { ...header, id }), headers.get(id));
const stableOptions = {
  id: 'canvas',
  label: 'Canvas',
  onInput: (event: any) => event,
  viewportCulling: CULL,
  resizeHandles: true,
  // One spec object per group, stable across renders, so a miss cannot be the host's doing.
  ...(HEADER ? { groupHeader: (node: any) => headerFor(node.id) } : {}),
};

const Editor = Schema.declare(
  (value): value is EditorState => typeof value === 'object' && value !== null,
);
const fixture = () => {
  let graph = nativeQualificationFixture(COUNT, NESTED).graph;
  if (NESTED) {
    // createEditor's default capabilities refuse ports on groups: drop them and their edges.
    const groups = new Set(
      graph.nodes.filter((node) => node.kind === 'group').map((node) => node.id),
    );
    graph = {
      ...graph,
      nodes: graph.nodes.map((node) => (groups.has(node.id) ? { ...node, ports: [] } : node)),
      edges: graph.edges.filter(
        (edge) => !groups.has(edge.source.node) && !groups.has(edge.target.node),
      ),
    };
  }
  return EDGES ? graph : { ...graph, edges: [] };
};
const Canvas = Html.component({ name: 'Canvas', model: Editor, message: BrowserInput }).make({
  init: () => createEditor(fixture()),
  update: ($, event) => {
    const start = performance.now();
    const next = updateEditor($.model, event);
    acc.update += performance.now() - start;
    if (MODE === 'count' && next !== $.model) identity($.model, next);
    return next;
  },
  view: (h, model) => {
    acc.views += 1;
    if (freeze && lastTree) return lastTree;
    const helper = h as any;
    if (MODE === 'count') {
      if (!helper.lazy.__counted) {
        const lazy = helper.lazy;
        helper.lazy = function (this: unknown, ...args: Array<unknown>) {
          counts.lazyCalls += 1;
          return lazy.apply(this, args);
        };
        helper.lazy.__counted = true;
      }
      const lazies = helper.store?.lazy;
      if (lazies !== undefined && lazies.missed === undefined) {
        lazies.missed = (entry: any, fn: Function, args: ReadonlyArray<unknown>) => {
          counts.misses += 1;
          const name = fn.name || '<anonymous>';
          bump(counts.byFn, name);
          let reason = 'no entry for first argument';
          if (entry !== undefined) {
            if (entry.round === lazies.round) reason = 'first argument shared';
            else if (entry.fn !== fn) reason = 'function changed';
            else {
              const changed: Array<number> = [];
              const length = Math.max(entry.args.length, args.length);
              for (let i = 0; i < length; i += 1) if (args[i] !== entry.args[i]) changed.push(i);
              reason = `argument(s) ${changed.join(',')} changed`;
            }
          }
          bump(counts.reasons, `${name}: ${reason}`);
        };
      }
    }
    const options = STABLE ? stableOptions : { ...stableOptions };
    const start = performance.now();
    const tree = View.toNode(graphSurface(h, model, options as any));
    acc.view += performance.now() - start;
    if (MODE === 'count') {
      compare(tree, lastTree);
      counts.totalElements += size(tree);
    }
    lastTree = tree;
    return tree;
  },
});

type Frame = {
  total: number;
  update: number;
  view: number;
  rest: number;
  views: number;
  ops: number;
};

const program = Effect.gen(function* () {
  yield* TestHost.mount(Canvas, {});
  yield* TestHost.settle;
  const { host } = yield* TestHost.TestHost;
  const surface = host.mounts().find((entry) => entry.mount.name === 'ZlozSurfaceInput');
  if (!surface) return yield* Effect.die('no surface input mount');
  surface.answer({ type: 'SurfaceMeasured', size: { width: 1440, height: 900 } });
  yield* TestHost.settle;

  const frame = (event: unknown) =>
    Effect.gen(function* () {
      host.clearOperations();
      const before = { ...acc };
      const start = performance.now();
      surface.answer(event as any);
      yield* TestHost.settle;
      const total = performance.now() - start;
      const update = acc.update - before.update;
      const view = acc.view - before.view;
      return {
        total,
        update,
        view,
        rest: total - update - view,
        views: acc.views - before.views,
        ops: host.operations().length,
      } satisfies Frame;
    });
  // Runs `RUNS` runs of `FRAMES` frames after `WARM` warm-up frames; median of run medians.
  let step = 0;
  const measure = (label: string, event: (index: number) => unknown, warm = WARM) =>
    Effect.gen(function* () {
      for (let i = 0; i < warm; i += 1) yield* frame(event((step += 1)));
      resetCounts();
      const runs: Array<Record<'total' | 'update' | 'view' | 'rest', number>> = [];
      let views = 0;
      let ops = 0;
      for (let run = 0; run < RUNS; run += 1) {
        const frames: Array<Frame> = [];
        for (let i = 0; i < FRAMES; i += 1) frames.push(yield* frame(event((step += 1))));
        views += frames.reduce((sum, item) => sum + item.views, 0);
        ops += frames.reduce((sum, item) => sum + item.ops, 0);
        runs.push({
          total: median(frames.map((item) => item.total)),
          update: median(frames.map((item) => item.update)),
          view: median(frames.map((item) => item.view)),
          rest: median(frames.map((item) => item.rest)),
        });
      }
      const frames = RUNS * FRAMES;
      const result = {
        label,
        total: round(median(runs.map((run) => run.total))),
        update: round(median(runs.map((run) => run.update))),
        view: round(median(runs.map((run) => run.view))),
        rest: round(median(runs.map((run) => run.rest))),
        totalRange: `${round(Math.min(...runs.map((run) => run.total)))}-${round(Math.max(...runs.map((run) => run.total)))}`,
        viewsPerFrame: views / frames,
        hostOpsPerFrame: round(ops / frames),
      };
      const counted =
        MODE === 'count'
          ? {
              label,
              lazyCalls: counts.lazyCalls / frames,
              lazyMisses: counts.misses / frames,
              elements: counts.totalElements / frames,
              newElements: counts.newElements / frames,
              nodeObjectsChanged: counts.nodesChanged / frames,
              presentedNodesChanged: counts.presentedNodesChanged / frames,
              edgeObjectsChanged: counts.edgesChanged / frames,
              portArraysChanged: counts.portArraysChanged / frames,
              portObjectsChanged: counts.portsChanged / frames,
              nodesArrayChanged: counts.nodesArrayChanged / frames,
              edgesArrayChanged: counts.edgesArrayChanged / frames,
              routesArrayChanged: counts.routesArrayChanged / frames,
              newByKind: [...counts.newByKind]
                .map(([kind, n]) => `${kind} x${round(n / frames)}`)
                .join('; '),
              missesByFn: [...counts.byFn]
                .map(([fn, n]) => `${fn} x${round(n / frames)}`)
                .join('; '),
              missReasons: [...counts.reasons]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 6)
                .map(([reason, n]) => `${reason} x${round(n / frames)}`)
                .join('; '),
            }
          : undefined;
      return { result, counted };
    });

  const rows: Array<unknown> = [];
  const countRows: Array<unknown> = [];
  const keep = (out: { result: unknown; counted: unknown }) => {
    rows.push(out.result);
    if (out.counted) countRows.push(out.counted);
  };
  // Optional: pan first so the END of the node array is on screen (PRE_PAN_Y screen pixels).
  if (PRE_PAN_Y !== 0) {
    yield* frame({ type: 'PanStarted', pointer: 3, point: { x: 700, y: 450 } });
    yield* frame({ type: 'PointerMoved', pointer: 3, point: { x: 700, y: 450 - PRE_PAN_Y } });
    yield* frame({ type: 'PointerReleased', pointer: 3 });
  }
  // Control 1: no gesture, the update returns the same Model, nothing renders.
  keep(
    yield* measure('idle (no render)', (i) => ({
      type: 'PointerMoved',
      pointer: 9,
      point: { x: 10 + (i % 2), y: 10 },
    })),
  );
  // Drag n1 one screen pixel per frame.
  yield* frame({ type: 'NodeDragStarted', id: DRAG_ID, pointer: 1, point: { x: 300, y: 60 } });
  let x = 300;
  keep(
    yield* measure('drag', () => ({
      type: 'PointerMoved',
      pointer: 1,
      point: { x: (x += 1), y: 60 },
    })),
  );
  // Control 2: same drag, the view hands back last frame's node, so the patch is empty.
  freeze = true;
  keep(
    yield* measure(
      'drag, view frozen (control)',
      () => ({ type: 'PointerMoved', pointer: 1, point: { x: (x += 1), y: 60 } }),
      5,
    ),
  );
  freeze = false;
  yield* frame({ type: 'PointerMoved', pointer: 1, point: { x: (x += 1), y: 60 } });
  yield* frame({ type: 'PointerReleased', pointer: 1 });
  // Pan one screen pixel per frame.
  yield* frame({ type: 'PanStarted', pointer: 2, point: { x: 700, y: 450 } });
  let pan = 700;
  keep(
    yield* measure('pan', () => ({
      type: 'PointerMoved',
      pointer: 2,
      point: { x: (pan -= 1), y: 450 },
    })),
  );
  yield* frame({ type: 'PointerReleased', pointer: 2 });
  // Selection moves between two visible nodes.
  keep(
    yield* measure('selection change', (i) => ({
      type: 'NodeSelected',
      id: i % 2 === 0 ? 'n2' : 'n3',
      additive: false,
    })),
  );

  console.log(
    JSON.stringify({
      nodes: COUNT,
      culling: CULL,
      nested: NESTED,
      header: HEADER,
      edges: EDGES,
      variant: VARIANT,
      indexed: env.INDEXED === '1',
      dragId: DRAG_ID,
      prePanY: PRE_PAN_Y,
      stableOptions: STABLE,
      mode: MODE,
      runs: RUNS,
      framesPerRun: FRAMES,
      treeSignature: lastTree ? signature(lastTree) : 0,
      treeElements: lastTree ? size(lastTree) : 0,
    }),
  );
  console.table(rows);
  if (countRows.length > 0) for (const row of countRows) console.log(JSON.stringify(row));
});

await Effect.runPromise(
  program.pipe(Effect.scoped, Effect.provide(TestHost.layer())) as Effect.Effect<void>,
);
