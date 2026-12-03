// Probe 12b: p12 part A again, on the graph object the EDITOR holds (createEditor(...).graph)
// instead of the fixture's own object, because the in-frame A/B (p11 INDEXED=1) saved far
// less than p12 predicted. Same control: paths must be identical.
import { nativeQualificationFixture } from '../../../../../apps/zloz-demo/src/qualification/fixture';
import { resolveEdgeGeometry } from '../../../../../packages/foldkit-zloz/src/edge-geometry';
import { createEditor } from '../../../../../packages/foldkit-zloz/src/index';
const median = (values: ReadonlyArray<number>) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
const time = (fn: () => unknown) => {
  for (let i = 0; i < 200; i += 1) fn();
  const runs: Array<number> = [];
  for (let run = 0; run < 5; run += 1) {
    const samples: Array<number> = [];
    for (let i = 0; i < 60; i += 1) {
      const start = performance.now();
      fn();
      samples.push(performance.now() - start);
    }
    runs.push(median(samples));
  }
  return Math.round(median(runs) * 1000) / 1000;
};
for (const [label, graph] of [
  ['fixture graph object', nativeQualificationFixture(1000, false).graph],
  ['editor graph object', createEditor(nativeQualificationFixture(1000, false).graph).graph],
] as const) {
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const minis = graph.edges.map((edge) => ({
    nodes: [byId.get(edge.source.node)!, byId.get(edge.target.node)!],
    edges: [edge],
  }));
  const full = () => graph.edges.map((edge) => resolveEdgeGeometry(graph, edge, {}).path);
  const mini = () =>
    graph.edges.map((edge, index) => resolveEdgeGeometry(minis[index] as any, edge, {}).path);
  console.log(label, {
    frozen: Object.isFrozen(graph.nodes[0]),
    pathsIdentical: JSON.stringify(full()) === JSON.stringify(mini()),
    fullGraphMs: time(full),
    twoNodeGraphMs: time(mini),
  });
}
