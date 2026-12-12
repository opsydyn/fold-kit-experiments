import { expect, test } from 'bun:test';

import { Effect, Schema } from 'effect';
import { Component, Mount, Renderer, UiSchema } from 'effect/ui';
import { BrowserHost, Html } from 'effect/ui/html';
import { HtmlScene } from 'effect/ui/html/testing';
import { Window } from 'happy-dom';

import { resolveEdgeGeometry } from '../src/edge-geometry';
import { graphSurface } from '../src/effect-ui';
import { surfaceInput } from '../src/effect-ui-input';
import { edgeEndpoints } from '../src/geometry';
import { createEditor, type ZlozGraph, type ZlozNode } from '../src/index';

const node = (id: string, x: number): ZlozNode => ({
  id,
  label: id,
  position: { x, y: 40 },
  size: { width: 120, height: 60 },
  ports: [
    { id: 'in', kind: 'input', side: 'left', offset: 0 },
    { id: 'out', kind: 'output', side: 'right', offset: 0 },
  ],
});
const edge = (id: string, source: string, target: string) => ({
  id,
  source: { node: source, port: 'out' },
  target: { node: target, port: 'in' },
});
const ab = edge('ab', 'a', 'b');
const bc = edge('bc', 'b', 'c');
const graph: ZlozGraph = {
  nodes: [node('a', 0), node('b', 200), node('c', 400)],
  edges: [ab, bc],
};
/** The graph after `id` moved: a new nodes array and one new node, as the editor makes it. */
const moved = (from: ZlozGraph, id: string): ZlozGraph => ({
  ...from,
  nodes: from.nodes.map((item) =>
    item.id === id ? { ...item, position: { x: item.position.x + 30, y: 90 } } : item,
  ),
});

test('an edge keeps its geometry object until one of its nodes changes', () => {
  const first = resolveEdgeGeometry(graph, ab);
  expect(resolveEdgeGeometry(graph, ab)).toBe(first);
  const next = moved(graph, 'c');
  // `c` is not an end of `ab`, so a new nodes array alone changes nothing for it.
  expect(resolveEdgeGeometry(next, ab)).toBe(first);
  const changed = resolveEdgeGeometry(next, bc);
  expect(changed).not.toBe(resolveEdgeGeometry(graph, bc));
  expect(changed.path).not.toBe(resolveEdgeGeometry(graph, bc).path);
});

test('a host geometry policy is asked every time', () => {
  let asked = 0;
  const policy = () => {
    asked += 1;
    return undefined;
  };
  resolveEdgeGeometry(graph, ab, { policy });
  resolveEdgeGeometry(graph, ab, { policy });
  expect(asked).toBe(2);
});

test('endpoints come from the first node with an id, and a missing one still throws', () => {
  const twice: ZlozGraph = { ...graph, nodes: [...graph.nodes, node('a', 900)] };
  expect(edgeEndpoints(twice, ab)).toEqual(edgeEndpoints(graph, ab));
  expect(() => edgeEndpoints({ ...graph, nodes: [node('a', 0)] }, ab)).toThrow(
    'Missing endpoint for ab',
  );
});

test('a repeated render of the surface rebuilds no memoised part, edges included', async () => {
  const editor = createEditor(graph);
  const Board = Html.component({
    name: 'EdgeMemoBoard',
    model: Schema.Null,
    message: Schema.Null,
  }).make({
    init: () => null,
    update: ({ model }) => model,
    view: (h) => graphSurface(h, editor, { id: 'memo', label: 'Memo board', onInput: () => null }),
  });
  await Effect.runPromise(
    Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Board, {});
      scene.expectMount(surfaceInput({})).expectLazyReused();
    }).pipe(Effect.scoped),
  );
});

test('one node move commits the new stroke and hit path in the same flush', async () => {
  const next = moved(graph, 'c');
  const before = createEditor(graph);
  const after = createEditor(next);
  const snapshots: Array<readonly (string | null | undefined)[]> = [];
  const observe = Mount.make('ObserveEdges', {}, (element: HTMLElement) => {
    const capture = () => {
      snapshots.push([
        element.querySelector('[data-flow-edge-stroke="ab"]')?.getAttribute('d'),
        element.querySelector('[data-flow-edge-stroke="bc"]')?.getAttribute('d'),
        element.querySelector('[data-flow-edge="bc"]')?.getAttribute('d'),
      ]);
    };
    return Renderer.onFlush({ before: capture, after: capture }).pipe(
      Effect.map(() => Component.noop),
    );
  });
  const Message = UiSchema.TaggedEnum({ MovedNode: {}, ObservedInput: {} });
  const Board = Html.component({
    name: 'EdgeFlushBoard',
    model: Schema.Boolean,
    message: Message,
  }).make({
    init: () => false,
    update: {
      MovedNode: () => true,
      ObservedInput: ($) => $.model,
    },
    view: (h, changed) =>
      h.div.onMount(observe()).children(
        graphSurface(h, changed ? after : before, {
          id: 'flush',
          label: 'Flush board',
          onInput: () => Message.ObservedInput(),
        }),
      ),
  });
  await Effect.runPromise(
    Effect.gen(function* () {
      const body: unknown = new Window().document.body;
      // SAFETY: Happy DOM implements the browser host's element operations.
      const root = yield* BrowserHost.mountEffect(Board, {}, body as HTMLElement);
      root.send(Message.MovedNode());
      yield* Effect.promise(() => new Promise<void>(queueMicrotask));
      const fixed = resolveEdgeGeometry(graph, ab).path;
      const oldPath = resolveEdgeGeometry(graph, bc).path;
      const newPath = resolveEdgeGeometry(next, bc).path;
      expect(newPath).not.toBe(oldPath);
      expect(snapshots).toEqual([
        [fixed, oldPath, oldPath],
        [fixed, newPath, newPath],
      ]);
    }).pipe(Effect.scoped),
  );
});
