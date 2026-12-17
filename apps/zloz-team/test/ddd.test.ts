import { expect, test } from 'bun:test';

import {
  createEditor,
  createOperationDocument,
  decideOperation,
  parseGraph,
  serializeGraph,
} from '@opsydyn/foldkit-zloz';

import * as Ddd from '../src/editor/ddd';
import { domainRoutes } from '../src/editor/ddd-routes';
import { connectionEndpoints } from '../src/editor/native-connections';
import { add, empty, orderBoard } from './ddd-fixture';

test('context maps retain subdomains, direction and SDK relationship semantics through the shared codec', () => {
  const graph = add(
    add(empty, 'bounded-context', 'Orders', '', 'core'),
    'bounded-context',
    'Billing',
    '',
    'supporting',
  );
  const editor = createEditor(graph);
  const a = Ddd.relationships(editor, Ddd.link());
  const source = a.sources[0]!.value;
  const pattern = 'strategic:customer-supplier';
  const choices = Ddd.relationships(editor, Ddd.Draft.Link({ source, pattern, target: '' }));
  expect(choices.targets.map((t) => t.nodeLabel)).toEqual(['Billing']);
  const draft = Ddd.Draft.Link({ source, pattern, target: choices.targets[0]!.value });
  const edge = Ddd.relationships(editor, draft).edge;
  if (!edge) throw Error('Missing edge');
  const decision = decideOperation(
    createOperationDocument(graph),
    {
      version: 1,
      operationId: '1',
      operation: { type: 'Connect', expectedVersion: 0, edge: { ...edge, id: 'link' } },
    },
    { teamId: 'team', diagramId: 'map', actorId: 'alice' },
  );
  const saved = parseGraph(serializeGraph(decision.document.graph));
  expect(saved.nodes[0]?.architecture).toMatchObject({ subdomain: 'core' });
  expect(saved.edges[0]).toMatchObject({
    source: { node: 'Orders' },
    target: { node: 'Billing' },
    label: 'Supplier → customer',
    architecture: { family: 'ddd', scope: 'strategic', role: 'customer-supplier' },
  });
  expect(Ddd.relationships(createEditor(saved), draft).edge).toBeUndefined();
  expect(Ddd.relationships(createEditor(saved), draft).alreadyConnected).toBe(true);
  expect(Ddd.relationships(createEditor(empty), draft).edge).toBeUndefined();
});

test('aggregate members use explicit parent membership and a full aggregate never spills onto the board', () => {
  let graph = add(empty, 'aggregate', 'Order');
  expect(graph.nodes[0]).toMatchObject({ kind: 'group', ports: [] });
  for (const name of ['Order root', 'Line', 'Price', 'Currency'])
    graph = add(graph, name === 'Order root' ? 'aggregate-root' : 'entity', name, 'Order');
  const restored = parseGraph(serializeGraph(graph));
  expect(
    restored.nodes.slice(1).every((n) => n.parentId === 'Order' && n.extent === 'parent'),
  ).toBe(true);
  expect(new Set(restored.nodes.map((n) => JSON.stringify(n.position))).size).toBe(5);
  expect(() => add(graph, 'entity', 'Another', 'Order')).toThrow(/space/i);
  expect(() => add(empty, 'entity', 'Another', 'Order')).toThrow(/aggregate/i);
  expect(() => add(empty, 'entity', '  ')).toThrow(/name/i);
});

test('tactical choices exclude incompatible nodes and never infer strategic links', () => {
  const graph = add(
    add(add(empty, 'aggregate-root', 'Order'), 'domain-event', 'Placed'),
    'bounded-context',
    'Sales',
  );
  const editor = createEditor(graph);
  const source = Ddd.relationships(editor, Ddd.link()).sources[0]!.value;
  const options = Ddd.relationships(
    editor,
    Ddd.Draft.Link({ source, pattern: 'tactical:emits', target: '' }),
  );
  expect(options.targets.map((t) => t.nodeLabel)).toEqual(['Placed']);
  expect(options.rules.every((r) => r.architecture.scope === 'tactical')).toBe(true);
});

test('a partnership cannot be duplicated from the opposite context', () => {
  const graph = add(add(empty, 'bounded-context', 'Orders'), 'bounded-context', 'Billing');
  const editor = createEditor(graph);
  const endpoints = Ddd.relationships(editor, Ddd.link()).sources;
  const draft = (index: number) => {
    const start = Ddd.Draft.Link({
      source: endpoints[index]!.value,
      pattern: 'strategic:partnership',
      target: '',
    });
    return { ...start, target: Ddd.relationships(editor, start).targets[0]!.value };
  };
  const edge = Ddd.relationships(editor, draft(0)).edge;
  if (!edge) throw Error('Missing partnership');
  const saved = createEditor({ ...graph, edges: [{ ...edge, id: 'partnership' }] });
  expect(connectionEndpoints(saved.graph.edges[0]!, 'Orders', 'Billing')).toBe(
    'Orders and Billing',
  );
  expect(Ddd.relationships(saved, draft(1)).edge).toBeUndefined();
});

test('Firefox order board routes clear the cards, aggregate heading and other labels', () => {
  const graph = orderBoard();
  const original = serializeGraph(graph);
  const routes = domainRoutes(graph);
  expect(routes).toHaveLength(7);
  const boxes = graph.nodes.map((n) => ({
    ...n.position,
    width: n.kind === 'group' ? 208 : n.size.width,
    height: n.kind === 'group' ? 40 : n.size.height,
  }));
  const frame = graph.nodes.find((n) => n.kind === 'group')!;
  boxes.push({
    x: frame.position.x + frame.size.width - 128,
    y: frame.position.y,
    width: 128,
    height: 40,
  });
  for (const { points, label, id } of routes) {
    const edge = graph.edges.find((e) => e.id === id)!;
    const source = graph.nodes.find((n) => n.id === edge.source.node)!;
    const target = graph.nodes.find((n) => n.id === edge.target.node)!;
    expect(points[0]).toEqual({
      x: source.position.x + source.size.width,
      y: source.position.y + source.size.height / 2,
    });
    expect(points.at(-1)).toEqual({
      x: target.position.x,
      y: target.position.y + target.size.height / 2,
    });
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!,
        b = points[i]!;
      expect(a.x === b.x || a.y === b.y).toBe(true);
      for (const box of boxes) {
        expect(
          Math.min(a.x, b.x) >= box.x + box.width ||
            Math.max(a.x, b.x) <= box.x ||
            Math.min(a.y, b.y) >= box.y + box.height ||
            Math.max(a.y, b.y) <= box.y,
        ).toBe(true);
      }
    }
    if (!label) throw Error('Missing label for ' + id);
    const x = label.position.x - label.size.width / 2,
      y = label.position.y - label.size.height / 2;
    for (const box of boxes)
      expect(
        x >= box.x + box.width ||
          x + label.size.width <= box.x ||
          y >= box.y + box.height ||
          y + label.size.height <= box.y,
      ).toBe(true);
    boxes.push({ x, y, ...label.size });
  }
  expect(serializeGraph(graph)).toBe(original);
  expect(
    domainRoutes({
      ...graph,
      edges: graph.edges.map((e) => ({ ...e, pathStyle: 'smooth' as const })),
    }),
  ).toHaveLength(0);
});
