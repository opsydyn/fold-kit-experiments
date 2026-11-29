import { expect, test } from 'bun:test';

import {
  applyLayout,
  updateEditor,
  createEditor,
  layoutRequest,
  portPosition,
  portBoundaryPosition,
  type ZlozGraph,
} from '@opsydyn/foldkit-zloz';
import ELK from 'elkjs/lib/elk.bundled.js';

import { createElkLayout } from '../src/index';

const graph: ZlozGraph = {
  nodes: [
    {
      id: 'root',
      label: 'Source',
      position: { x: 10, y: 10 },
      size: { width: 140, height: 90 },
      ports: [{ id: 'p:0:0', kind: 'output', side: 'right', offset: 0.25 }],
    },
    {
      id: 'n:0',
      label: 'Sink',
      position: { x: 10, y: 10 },
      size: { width: 180, height: 120 },
      ports: [{ id: 'in', kind: 'input', side: 'left', offset: 0.75 }],
    },
  ],
  edges: [
    { id: 'e:0', source: { node: 'root', port: 'p:0:0' }, target: { node: 'n:0', port: 'in' } },
  ],
};
const nodeA = graph.nodes[0];
const nodeB = graph.nodes[1];
if (!nodeA || !nodeB) throw new Error('Fixture requires two nodes');

/* oxlint-disable anti-slop/no-shape-in-symbol-names -- Geometric node shapes are domain concepts here, not structural placeholder names. */
test('real ELK retains architecture envelopes and joins curved defaults and authored anchors', async () => {
  const shaped: ZlozGraph = {
    ...graph,
    nodes: [
      {
        ...nodeA,
        architecture: { family: 'c4', role: 'container' },
        appearance: { shape: 'cylinder' },
        ports: [{ id: 'p:0:0', kind: 'output', side: 'top', offset: 0 }],
      },
      {
        ...nodeB,
        architecture: { family: 'ddd', role: 'repository' },
        appearance: { shape: 'rounded-rectangle' },
        ports: [{ id: 'in', kind: 'input', side: 'left', anchor: { x: 0.2, y: 0.8 } }],
      },
    ],
  };
  const before = createEditor(shaped);
  const request = layoutRequest(before, 'architecture');
  const result = await createElkLayout()(request);
  const arranged = applyLayout(before, request, result);
  const source = arranged.graph.nodes[0]!,
    target = arranged.graph.nodes[1]!;
  expect(source.size).toEqual(nodeA.size);
  expect(target.size).toEqual(nodeB.size);
  expect(source.architecture).toEqual(shaped.nodes[0]?.architecture);
  expect(result.routes[0]?.points[0]).toEqual({ x: source.position.x, y: source.position.y + 16 });
  expect(result.routes[0]?.points.at(-1)).toEqual({
    x: target.position.x + 36,
    y: target.position.y + 96,
  });
});
/* oxlint-enable anti-slop/no-shape-in-symbol-names */

test('real ELK lays out variable-size nodes, fixed ports and routes without mutating the input', async () => {
  const request = layoutRequest(createEditor(graph), 'arrange:1');
  const before = JSON.stringify(request);
  const result = await createElkLayout()(request);
  expect(result.requestId).toBe('arrange:1');
  expect(result.revision).toBe(0);
  const source = result.positions.find((n) => n.id === 'root');
  const target = result.positions.find((n) => n.id === 'n:0');
  if (!source || !target) throw new Error('Missing laid-out nodes');
  expect(target.x).toBeGreaterThan(source.x + 140);
  expect(result.routes).toHaveLength(1);
  expect(result.routes[0]?.id).toBe('e:0');
  expect(result.routes[0]?.points[0]).toEqual(
    portPosition({ ...nodeA, position: source }, 'p:0:0'),
  );
  expect(result.routes[0]?.points.at(-1)).toEqual(
    portPosition({ ...nodeB, position: target }, 'in'),
  );
  expect(JSON.stringify(request)).toBe(before);
});

test('published routes retain intermediate ELK bends in order between their ports', async () => {
  const layout = createElkLayout({
    elk: {
      layout: async (input) => {
        const result = await new ELK().layout(input);
        const [source, target] = result.children ?? [];
        const edge = result.edges?.[0];
        if (!source || !target || !edge) throw new Error('Expected two nodes and one edge');
        Object.assign(source, { x: 0, y: 1.5 });
        Object.assign(target, { x: 300, y: 10 });
        edge.sections = [
          {
            id: 'section',
            startPoint: { x: 140, y: 24 },
            bendPoints: [
              { x: 200, y: 24 },
              { x: 200, y: 100 },
            ],
            endPoint: { x: 300, y: 100 },
          },
        ];
        return result;
      },
    },
  });
  const result = await layout(layoutRequest(createEditor(graph), 'bent-route'));
  expect(result.routes).toEqual([
    {
      id: 'e:0',
      points: [
        { x: 140, y: 24 },
        { x: 200, y: 24 },
        { x: 200, y: 100 },
        { x: 300, y: 100 },
      ],
    },
  ]);
});

test('empty and disconnected graphs remain valid; caller-supplied engines retain ownership', async () => {
  const empty = await createElkLayout()(
    layoutRequest(createEditor({ nodes: [], edges: [] }), 'empty'),
  );
  expect(empty.positions).toEqual([]);
  expect(empty.routes).toEqual([]);
  const result = await createElkLayout({ direction: 'DOWN' })(
    layoutRequest(createEditor({ ...graph, edges: [] }), 'separate'),
  );
  expect(result.positions).toHaveLength(2);
  expect(new Set(result.positions.map((p) => `${p.x},${p.y}`)).size).toBe(2);
});

test('engine failures propagate instead of publishing fabricated positions', async () => {
  const error = new Error('Layout failed');
  const layout = createElkLayout({ elk: { layout: () => Promise.reject(error) } });
  await expect(layout(layoutRequest(createEditor(graph), 'failed'))).rejects.toBe(error);
});

test('real ELK lays out nested boundaries and joins routes that cross them', async () => {
  const boundary = {
    kind: 'group' as const,
    label: 'Boundary',
    position: { x: 0, y: 0 },
    size: { width: 600, height: 400 },
    ports: [],
  };
  const before = createEditor({
    nodes: [
      { ...boundary, id: 'outer' },
      { ...boundary, id: 'inner', parentId: 'outer' },
      { ...nodeA, parentId: 'outer' },
      { ...nodeB, parentId: 'inner' },
    ],
    edges: graph.edges,
  });
  for (const direction of ['RIGHT', 'DOWN'] as const) {
    const request = layoutRequest(before, direction);
    const result = await createElkLayout({ direction })(request);
    const arranged = applyLayout(before, request, result);
    const nodes = new Map(arranged.graph.nodes.map((node) => [node.id, node]));
    for (const node of arranged.graph.nodes) {
      if (node.parentId === undefined) continue;
      const parent = nodes.get(node.parentId);
      if (!parent) throw new Error('Missing parent');
      expect(node.position.x).toBeGreaterThanOrEqual(parent.position.x);
      expect(node.position.y).toBeGreaterThanOrEqual(parent.position.y + 52);
      expect(node.position.x + node.size.width).toBeLessThanOrEqual(
        parent.position.x + parent.size.width,
      );
      expect(node.position.y + node.size.height).toBeLessThanOrEqual(
        parent.position.y + parent.size.height,
      );
    }
    const source = nodes.get(nodeA.id);
    const sink = nodes.get(nodeB.id);
    if (!source || !sink) throw new Error('Missing endpoints');
    expect(arranged.routes[0]?.points[0]).toEqual(portPosition(source, 'p:0:0'));
    expect(arranged.routes[0]?.points.at(-1)).toEqual(portPosition(sink, 'in'));
    expect(updateEditor(arranged, { type: 'UndoPressed' }).graph).toEqual(before.graph);
  }
});

test('custom anchors route through declared boundary hints and rejoin authored endpoints', async () => {
  const authored: ZlozGraph = {
    ...graph,
    nodes: graph.nodes.map((node) => ({
      ...node,
      ports: node.ports.map((port) => ({
        id: port.id,
        kind: port.kind,
        side: port.side,
        anchor: {
          x: port.kind === 'output' ? 0.75 : 0.25,
          y: port.kind === 'output' ? 0.15 : 0.85,
        },
      })),
    })),
  };
  const before = createEditor(authored),
    request = layoutRequest(before, 'anchors');
  const result = await createElkLayout()(request),
    arranged = applyLayout(before, request, result);
  const route = result.routes[0],
    source = arranged.graph.nodes[0],
    target = arranged.graph.nodes[1];
  expect(route).toBeDefined();
  expect(source).toBeDefined();
  expect(target).toBeDefined();
  if (!route || !source || !target) return;
  expect(route.points[0]).toEqual(portPosition(source, 'p:0:0'));
  expect(route.points.at(-1)).toEqual(portPosition(target, 'in'));
  expect(route.points[1]?.x).toBe(source.position.x + source.size.width);
  expect(route.points.at(-2)?.x).toBe(target.position.x);
  expect(arranged.graph.nodes.map((node) => node.ports)).toEqual(
    authored.nodes.map((node) => node.ports),
  );
  expect(updateEditor(arranged, { type: 'UndoPressed' }).graph).toEqual(before.graph);
});

test('custom anchors retain their boundary hints for every side under real ELK', async () => {
  const opposite = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' } as const;
  for (const side of ['left', 'right', 'top', 'bottom'] as const) {
    const authored: ZlozGraph = {
      ...graph,
      nodes: graph.nodes.map((node) => ({
        ...node,
        ports: node.ports.map((port) => ({
          id: port.id,
          kind: port.kind,
          side: port.kind === 'output' ? side : opposite[side],
          anchor: { x: 0.3, y: 0.7 },
        })),
      })),
    };
    const state = createEditor(authored),
      request = layoutRequest(state, side),
      result = await createElkLayout()(request),
      arranged = applyLayout(state, request, result);
    const source = arranged.graph.nodes[0],
      target = arranged.graph.nodes[1],
      route = result.routes[0];
    expect(route).toBeDefined();
    if (!source || !target || !route) return;
    expect(route.points[1]?.x).toBeCloseTo(portBoundaryPosition(source, 'p:0:0').x, 8);
    expect(route.points[1]?.y).toBeCloseTo(portBoundaryPosition(source, 'p:0:0').y, 8);
    expect(route.points.at(-2)?.x).toBeCloseTo(portBoundaryPosition(target, 'in').x, 8);
    expect(route.points.at(-2)?.y).toBeCloseTo(portBoundaryPosition(target, 'in').y, 8);
  }
});

test('configured spacing and direction apply inside a compound boundary', async () => {
  const spacing = 160;
  const before = createEditor({
    nodes: [
      {
        id: 'boundary',
        kind: 'group',
        label: 'Boundary',
        position: { x: 0, y: 0 },
        size: { width: 600, height: 400 },
        ports: [],
      },
      ...graph.nodes.map((n) => ({ ...n, parentId: 'boundary' })),
    ],
    edges: graph.edges,
  });
  for (const direction of ['RIGHT', 'DOWN'] as const) {
    const request = layoutRequest(before, `nested-${direction}`);
    const result = await createElkLayout({ direction, spacing })(request);
    const a = result.positions.find((p) => p.id === 'root'),
      b = result.positions.find((p) => p.id === 'n:0');
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    if (!a || !b) return;
    const source = before.graph.nodes.find((n) => n.id === 'root');
    expect(source).toBeDefined();
    if (!source) return;
    const gap =
      direction === 'RIGHT' ? b.x - a.x - source.size.width : b.y - a.y - source.size.height;
    expect(gap).toBeGreaterThanOrEqual(spacing);
  }
});

test('real ELK reserves explicit label envelopes in compound layouts and returns world-centered boxes', async () => {
  const before = createEditor(
    {
      nodes: [
        {
          id: 'boundary',
          kind: 'group',
          label: 'Boundary',
          position: { x: 75, y: 100 },
          size: { width: 600, height: 400 },
          ports: [],
        },
        ...graph.nodes.map((n) => ({ ...n, parentId: 'boundary' })),
      ],
      edges: graph.edges,
    },
    { readOnly: true },
  );
  for (const direction of ['RIGHT', 'DOWN'] as const) {
    const request = layoutRequest(before, `labels-${direction}`, {
      edgeLabels: graph.edges.map((e) => ({ id: e.id, size: { width: 280, height: 60 } })),
    });
    const result = await createElkLayout({ direction, spacing: 96 })(request);
    const route = result.routes[0];
    expect(route?.label?.size).toEqual({ width: 280, height: 60 });
    if (!route?.label) throw new Error('Missing requested label');
    const box = route.label;
    for (const node of graph.nodes) {
      const pos = result.positions.find((p) => p.id === node.id);
      if (!pos) throw new Error('Missing positioned node');
      const overlaps =
        box.position.x + box.size.width / 2 > pos.x &&
        box.position.x - box.size.width / 2 < pos.x + node.size.width &&
        box.position.y + box.size.height / 2 > pos.y &&
        box.position.y - box.size.height / 2 < pos.y + node.size.height;
      expect(overlaps).toBe(false);
    }
  }
});

test('caller engines cannot omit or falsify requested label boxes', async () => {
  const request = layoutRequest(createEditor(graph), 'label-failure', {
    edgeLabels: [{ id: 'e:0', size: { width: 176, height: 36 } }],
  });
  for (const labels of [
    [],
    [{ id: 'l:0', x: NaN, y: 0, width: 176, height: 36 }],
    [{ id: 'l:0', x: 0, y: 0, width: 175, height: 36 }],
  ]) {
    const layout = createElkLayout({
      elk: {
        layout: async (input) => {
          const result = await new ELK().layout(input);
          for (const edge of result.edges ?? []) edge.labels = labels;
          return result;
        },
      },
    });
    await expect(layout(request)).rejects.toThrow('label box');
  }
});

test('real ELK reserves nested and empty group headings, including widths larger than child content, in both directions', async () => {
  const group = {
    kind: 'group' as const,
    label: 'Boundary',
    position: { x: 0, y: 0 },
    size: { width: 300, height: 300 },
    ports: [],
  };
  const state = createEditor({
    nodes: [
      { ...group, id: 'outer' },
      { ...group, id: 'inner', parentId: 'outer' },
      { ...group, id: 'empty', parentId: 'outer' },
      ...graph.nodes.map((n) => ({ ...n, parentId: 'inner' })),
      { ...nodeB, id: 'outside' },
    ],
    edges: [
      ...graph.edges,
      {
        id: 'cross-boundary',
        source: { node: nodeA.id, port: 'p:0:0' },
        target: { node: 'outside', port: 'in' },
      },
    ],
  });
  const headers = [
    {
      id: 'outer',
      size: { width: 1200, height: 140 },
      padding: { top: 20, right: 40, bottom: 24, left: 32 },
      gap: 28,
    },
    {
      id: 'inner',
      size: { width: 800, height: 96 },
      padding: { top: 8, right: 20, bottom: 24, left: 16 },
      gap: 12,
    },
    {
      id: 'empty',
      size: { width: 600, height: 80 },
      padding: { top: 12, right: 12, bottom: 12, left: 12 },
      gap: 10,
    },
  ];
  for (const direction of ['RIGHT', 'DOWN'] as const) {
    for (const profile of ['wide', 'tall'] as const) {
      const requestedHeaders =
        profile === 'wide'
          ? headers
          : headers.map((header) => ({
              ...header,
              size: { width: header.size.height, height: header.size.width },
            }));
      const request = layoutRequest(state, `headers:${direction}:${profile}`, {
        groupHeaders: requestedHeaders,
      });
      const result = await createElkLayout({ direction, spacing: 64 })(request);
      const applied = applyLayout(state, request, result);
      for (const hint of requestedHeaders) {
        const parent = applied.graph.nodes.find((n) => n.id === hint.id);
        if (!parent) throw new Error('Missing group');
        expect(parent.size.width).toBeGreaterThanOrEqual(
          hint.padding.left + hint.size.width + hint.padding.right,
        );
        expect(parent.size.height).toBeGreaterThanOrEqual(
          hint.padding.top + hint.size.height + hint.gap + hint.padding.bottom,
        );
        for (const child of applied.graph.nodes.filter((n) => n.parentId === hint.id)) {
          expect(child.position.y - parent.position.y).toBeGreaterThanOrEqual(
            hint.padding.top + hint.size.height + hint.gap,
          );
          expect(child.position.x - parent.position.x).toBeGreaterThanOrEqual(hint.padding.left);
        }
      }
      expect(applied.graph.edges).toBe(state.graph.edges);
      expect(applied.past).toHaveLength(1);
    }
  }
});

test('ELK accepts explicit loose requests without rewriting ordered port identity', async () => {
  const loose = {
    ...graph,
    nodes: graph.nodes.map((node) => ({
      ...node,
      ports: node.ports.map((port) => ({ ...port, kind: 'input' as const })),
    })),
  };
  const request = {
    requestId: 'loose-elk',
    revision: 0,
    graph: loose,
    connectionMode: 'loose' as const,
  };
  const before = JSON.stringify(request);
  const result = await createElkLayout()(request);
  expect(result.routes.map((route) => route.id)).toEqual(loose.edges.map((edge) => edge.id));
  expect(result.positions.map((position) => position.id).sort()).toEqual(
    loose.nodes.map((node) => node.id).sort(),
  );
  expect(JSON.stringify(request)).toBe(before);
  await expect(createElkLayout()({ ...request, connectionMode: 'strict' })).rejects.toThrow();
});
