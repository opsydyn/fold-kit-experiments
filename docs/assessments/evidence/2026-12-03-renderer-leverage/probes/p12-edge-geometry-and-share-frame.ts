// Probe 12, two parts.
// A. What the per-edge geometry step of the Zloz view costs, and how much of it is the two
//    linear `graph.nodes.find` scans in edgeEndpoints (packages/foldkit-zloz/src/geometry.ts:250-251).
//    Same function, same edges: once with the full graph, once with a two-node graph holding
//    only the edge's endpoints (control: paths must be identical).
// B. Whether a remote snapshot keeps object identity for unchanged nodes in the Teams board
//    (apps/zloz-team/src/editor/share-frame.ts). Control: without shareFrame every object is new.
//   bun --conditions=production p12-edge-geometry-and-share-frame.ts
import { nativeQualificationFixture } from '../../../../../apps/zloz-demo/src/qualification/fixture';
import { shareFrame } from '../../../../../apps/zloz-team/src/editor/share-frame';
import { resolveEdgeGeometry } from '../../../../../packages/foldkit-zloz/src/edge-geometry';

const median = (values: ReadonlyArray<number>) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
const round = (value: number) => Math.round(value * 1000) / 1000;

for (const count of [100, 1000] as const) {
  const graph = nativeQualificationFixture(count, false).graph;
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const minis = graph.edges.map((edge) => ({
    nodes: [byId.get(edge.source.node)!, byId.get(edge.target.node)!],
    edges: [edge],
  }));
  const full = () => graph.edges.map((edge) => resolveEdgeGeometry(graph, edge, {}).path);
  const mini = () =>
    graph.edges.map((edge, index) => resolveEdgeGeometry(minis[index] as any, edge, {}).path);
  const same = JSON.stringify(full()) === JSON.stringify(mini());
  const time = (fn: () => unknown) => {
    for (let i = 0; i < 20; i += 1) fn();
    const runs: Array<number> = [];
    for (let run = 0; run < 5; run += 1) {
      const samples: Array<number> = [];
      for (let i = 0; i < 30; i += 1) {
        const start = performance.now();
        fn();
        samples.push(performance.now() - start);
      }
      runs.push(median(samples));
    }
    return round(median(runs));
  };
  console.log({
    nodes: count,
    edges: graph.edges.length,
    pathsIdentical: same,
    geometryAllEdgesFullGraphMs: time(full),
    geometryAllEdgesTwoNodeGraphMs: time(mini),
  });
}

// B. identity after a remote snapshot
const base = { document: { graph: nativeQualificationFixture(1000, false).graph } } as any;
const wire = (value: unknown) => JSON.parse(JSON.stringify(value));
const changed = (before: any, after: any) => {
  const was = new Map<string, any>(before.document.graph.nodes.map((node: any) => [node.id, node]));
  let nodes = 0;
  let ports = 0;
  for (const node of after.document.graph.nodes) {
    if (was.get(node.id) !== node) nodes += 1;
    if (was.get(node.id)?.ports !== node.ports) ports += 1;
  }
  const edgesWas = new Map<string, any>(
    before.document.graph.edges.map((edge: any) => [edge.id, edge]),
  );
  let edges = 0;
  for (const edge of after.document.graph.edges) if (edgesWas.get(edge.id) !== edge) edges += 1;
  return { nodeObjectsChanged: nodes, portArraysChanged: ports, edgeObjectsChanged: edges };
};
const moved = wire(base);
moved.document.graph.nodes[500].position.x += 10;
const removed = wire(base);
removed.document.graph.nodes.splice(500, 1);
removed.document.graph.edges = removed.document.graph.edges.filter(
  (edge: any) => edge.source.node !== 'n500' && edge.target.node !== 'n500',
);
const added = wire(base);
added.document.graph.nodes.push({ ...wire(base.document.graph.nodes[0]), id: 'extra' });
console.log('remote snapshot, 1,000 nodes, objects whose identity changed:');
console.table([
  { case: 'control: identical snapshot, no shareFrame', ...changed(base, wire(base)) },
  { case: 'identical snapshot through shareFrame', ...changed(base, shareFrame(base, wire(base))) },
  { case: 'one node moved', ...changed(base, shareFrame(base, moved)) },
  { case: 'one node appended', ...changed(base, shareFrame(base, added)) },
  { case: 'node 500 deleted (array shifts)', ...changed(base, shareFrame(base, removed)) },
]);
