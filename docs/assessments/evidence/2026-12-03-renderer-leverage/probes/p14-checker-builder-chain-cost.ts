// Checker probe 14: what a chain of `.attr()` calls costs on Effect UI 4.2.0's immutable
// element builder (View.ts:1536-1556: every defined `.attr` copies the builder and the
// attribute record), against one `.attrs({...})` call (View.ts:1562: one copy), for the two
// shapes Zloz builds on every render: a node wrapper (effect-ui-nodes.ts:153-178, about 10
// defined attributes) and an edge (effect-ui-edges.ts:58-80, 4 elements).
// Also: the cost of 4,000 JSON.stringify lazy keys per frame (effect-ui-nodes.ts:93, 200;
// effect-ui-ports.ts:134; effect-ui-resize.ts:43) against a template string.
// CONTROL: both builds must give the same attributes (checked), and an empty loop is timed.
//   bun --conditions=production p14-checker-builder-chain-cost.ts
import { View } from 'effect/ui';
import { Html } from 'effect/ui/html';

const N = 1000;
const el = (tag: string) => new Html.Element<never>(tag);
const style = (i: number) => ({
  left: `${i}px`,
  top: `${i * 2}px`,
  width: '180px',
  height: '72px',
});

const nodeChained = (i: number) =>
  el('div')
    .key(`n${i}`)
    .class('zloz-ui-node')
    .attr('data-flow-node', `n${i}`)
    .attr('data-flow-x', String(i))
    .attr('data-flow-y', String(i * 2))
    .attr('data-flow-group', undefined)
    .attr('data-flow-group-drop-target', undefined)
    .attr('data-node-kind', 'node')
    .attr('data-flow-group-collapsed', undefined)
    .attr('data-notation', undefined)
    .attr('data-node-id', `n${i}`)
    .attr('data-node-outline', undefined)
    .attr('data-selection-preview', undefined)
    .attr('data-flow-selection-preview', undefined)
    .style(style(i))
    .children();
const nodeBatched = (i: number) =>
  el('div')
    .key(`n${i}`)
    .class('zloz-ui-node')
    .attrs({
      'data-flow-node': `n${i}`,
      'data-flow-x': String(i),
      'data-flow-y': String(i * 2),
      'data-flow-group': undefined,
      'data-flow-group-drop-target': undefined,
      'data-node-kind': 'node',
      'data-flow-group-collapsed': undefined,
      'data-notation': undefined,
      'data-node-id': `n${i}`,
      'data-node-outline': undefined,
      'data-selection-preview': undefined,
      'data-flow-selection-preview': undefined,
    })
    .style(style(i))
    .children();

const d = (i: number) => `M ${i} 0 C ${i + 40} 0, ${i + 60} 100, ${i + 100} 100`;
const edgeChained = (i: number) =>
  el('g')
    .key(`edge:e${i}`)
    .children(
      el('g')
        .style({ pointerEvents: 'none' })
        .children(
          el('path')
            .attr('data-flow-edge-stroke', `e${i}`)
            .attr('d', d(i))
            .attr('fill', 'none')
            .attr('stroke', 'var(--flow-edge, var(--muted, #64748b))')
            .attr('stroke-width', 'var(--flow-edge-width, 3)')
            .attr('stroke-dasharray', undefined)
            .attr('marker-end', 'url(#canvas-arrow)')
            .children(),
        ),
      el('path')
        .attr('data-flow-edge', `e${i}`)
        .attr('data-selected', 'false')
        .attr('d', d(i))
        .attr('fill', 'none')
        .attr('stroke', 'transparent')
        .attr('stroke-width', '16')
        .style({ pointerEvents: 'stroke', cursor: 'pointer' })
        .children(),
    );
const edgeBatched = (i: number) =>
  el('g')
    .key(`edge:e${i}`)
    .children(
      el('g')
        .style({ pointerEvents: 'none' })
        .children(
          el('path')
            .attrs({
              'data-flow-edge-stroke': `e${i}`,
              d: d(i),
              fill: 'none',
              stroke: 'var(--flow-edge, var(--muted, #64748b))',
              'stroke-width': 'var(--flow-edge-width, 3)',
              'stroke-dasharray': undefined,
              'marker-end': 'url(#canvas-arrow)',
            })
            .children(),
        ),
      el('path')
        .attrs({
          'data-flow-edge': `e${i}`,
          'data-selected': 'false',
          d: d(i),
          fill: 'none',
          stroke: 'transparent',
          'stroke-width': '16',
        })
        .style({ pointerEvents: 'stroke', cursor: 'pointer' })
        .children(),
    );

const shape = (node: any): string =>
  node._tag !== 'Element'
    ? node._tag
    : `${node.tag}|${node.elementKey ?? ''}|${JSON.stringify(Object.entries(node.attrs ?? {}).sort())}|${JSON.stringify(node.props ?? {})}|${node.children.map(shape).join(',')}`;
const same = (a: (i: number) => unknown, b: (i: number) => unknown) =>
  shape(View.toNode(a(7) as any)) === shape(View.toNode(b(7) as any));

const median = (values: ReadonlyArray<number>) =>
  [...values].sort((x, y) => x - y)[Math.floor(values.length / 2)]!;
let sink = 0;
const time = (label: string, pass: () => void) => {
  for (let i = 0; i < 300; i += 1) pass();
  const runs: Array<number> = [];
  for (let run = 0; run < 5; run += 1) {
    const start = performance.now();
    for (let i = 0; i < 100; i += 1) pass();
    runs.push((performance.now() - start) / 100);
  }
  return { label, msPerPassOf1000: Math.round(median(runs) * 1000) / 1000 };
};
const each = (build: (i: number) => unknown) => () => {
  for (let i = 0; i < N; i += 1) sink += (View.toNode(build(i) as any) as any).children.length;
};

console.log({
  nodeBuildsEqual: same(nodeChained, nodeBatched),
  edgeBuildsEqual: same(edgeChained, edgeBatched),
});
console.table([
  time('control: empty loop x1000', () => {
    for (let i = 0; i < N; i += 1) sink += i & 1;
  }),
  time('node wrapper, chained .attr x12 (today)', each(nodeChained)),
  time('node wrapper, one .attrs({...})', each(nodeBatched)),
  time('edge (4 elements), chained .attr (today)', each(edgeChained)),
  time('edge (4 elements), .attrs({...})', each(edgeBatched)),
  time('lazy keys: JSON.stringify x4000', () => {
    for (let i = 0; i < N; i += 1) {
      sink += JSON.stringify(['canvas', 'title', `n${i}`]).length;
      sink += JSON.stringify(['canvas', 'notation', `n${i}`]).length;
      sink += JSON.stringify(['canvas', 'port', `n${i}`, 'in']).length;
      sink += JSON.stringify(['canvas', 'width', `n${i}`]).length;
    }
  }),
  time('lazy keys: template string x4000', () => {
    for (let i = 0; i < N; i += 1) {
      const id = `n${i}`;
      sink += `canvas\u0000title\u0000${id}`.length;
      sink += `canvas\u0000notation\u0000${id}`.length;
      sink += `canvas\u0000port\u0000${id}\u0000in`.length;
      sink += `canvas\u0000width\u0000${id}`.length;
    }
  }),
]);
console.log({ sink: sink > 0 });
