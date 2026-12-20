import {
  portPosition,
  type EdgeRoute,
  type EditorState,
  type Point,
  type ZlozGraph,
  type ZlozEdge,
  type ZlozNode,
} from '@opsydyn/foldkit-zloz';

type Box = { id?: string; left: number; top: number; right: number; bottom: number };
function box(node: ZlozNode): Box {
  // Members may cross the frame boundary, never the aggregate heading.
  return {
    id: node.id,
    left: node.position.x - 6,
    top: node.position.y - 6,
    right: node.position.x + node.size.width + 6,
    bottom: node.position.y + (node.kind === 'group' ? 40 : node.size.height) + 6,
  };
}
function crosses(a: Point, b: Point, r: Box) {
  return (
    Math.max(a.x, b.x) > r.left &&
    Math.min(a.x, b.x) < r.right &&
    Math.max(a.y, b.y) > r.top &&
    Math.min(a.y, b.y) < r.bottom
  );
}

function simplify(points: Point[]) {
  const path: Point[] = [];
  for (const p of points) {
    const a = path.at(-2),
      b = path.at(-1);
    if (b && p.x === b.x && p.y === b.y) continue;
    if (a && b && ((a.x === b.x && p.x === b.x) || (a.y === b.y && p.y === b.y))) path.pop();
    path.push(p);
  }
  return path;
}

function labelBox(position: Point, width: number): Box {
  return {
    left: position.x - width / 2,
    right: position.x + width / 2,
    top: position.y - 24,
    bottom: position.y + 24,
  };
}
function overlaps(a: Box, b: Box) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

type Segment = { a: Point; b: Point };
function chooseRoute(
  edge: ZlozEdge,
  start: Point,
  end: Point,
  entryX: number,
  rows: Set<number>,
  cards: Box[],
  badges: Box[],
  used: Segment[],
  width: number,
) {
  let best: EdgeRoute | undefined;
  let cost = Infinity;
  // Prefer a straight run, then a dogleg through an open row. Keep both
  // sockets horizontal, including when the target is behind the source.
  const lanes = new Set([start.y, end.y, (start.y + end.y) / 2, ...rows]);
  // Adjacent root and value-object sockets have a 38px gutter. Separate
  // parallel sections even when two relationships share the same socket.
  for (const lead of [10, 19, 28]) {
    const exit = { ...start, x: start.x + lead };
    const entry = { ...end, x: entryX - lead };
    if (Math.abs(entry.x - exit.x) < 7 && entry.x !== exit.x) continue;
    for (const y of lanes) {
      const path = simplify([start, exit, { x: exit.x, y }, { x: entry.x, y }, entry, end]);
      if (path.length < 2 || path[1]!.x <= start.x || path.at(-2)!.x >= end.x) continue;
      const segments = path.slice(1).map((b, i) => ({ a: path[i]!, b }));
      let score = path.length * 12;
      // A second link from the same port branches at the middle of the gutter.
      if (lead !== 19 && used.some((s) => s.a.x === start.x && s.a.y === start.y)) score += 60;
      let blocked = false;
      for (const { a, b } of segments) {
        if (
          cards.some(
            (r) =>
              crosses(a, b, r) &&
              !(a === start && r.id === edge.source.node) &&
              !(b === end && r.id === edge.target.node),
          ) ||
          badges.some((r) => crosses(a, b, r))
        ) {
          blocked = true;
          break;
        }
        score += Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
        for (const other of used) {
          if (
            (a.x === b.x && other.a.x === other.b.x && Math.abs(other.a.x - a.x) < 7) ||
            (a.y === b.y && other.a.y === other.b.y && Math.abs(other.a.y - a.y) < 7)
          ) {
            const axis = a.x === b.x ? 'y' : 'x';
            const overlap =
              Math.min(Math.max(a[axis], b[axis]), Math.max(other.a[axis], other.b[axis])) -
              Math.max(Math.min(a[axis], b[axis]), Math.min(other.a[axis], other.b[axis]));
            score += Math.max(0, overlap) * 6;
          }
        }
      }
      if (blocked || score >= cost) continue;
      for (const { a, b } of segments) {
        for (const t of [0.5, 0.3, 0.7]) {
          const position = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
          const label = labelBox(position, width);
          if (
            cards.some((r) => overlaps(r, label)) ||
            badges.some((r) => overlaps(r, label)) ||
            used.some((s) => crosses(s.a, s.b, label))
          )
            continue;
          const total = score + (a.x === b.x ? 40 : 0) + (t === 0.5 ? 0 : 12);
          if (total < cost) {
            best = { id: edge.id, points: path, label: { position, size: { width, height: 48 } } };
            cost = total;
          }
        }
      }
    }
  }
  return best;
}

// SDK routes are transient view data. Identity memoization keeps camera,
// focus and presence updates from searching the same corridors again.
const cache = new WeakMap<ZlozGraph, readonly EdgeRoute[]>();
export function domainRoutes(graph: ZlozGraph): readonly EdgeRoute[] {
  const cached = cache.get(graph);
  if (cached) return cached;
  if (graph.nodes.length > 120) return [];
  const edges = graph.edges.filter(
    (e) => e.architecture?.family === 'ddd' && !e.waypoints && e.pathStyle === undefined,
  );
  // Bound synchronous work during drags. Larger imported maps retain SDK geometry.
  if (!edges.length || edges.length > 80) {
    cache.set(graph, []);
    return [];
  }
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const cards = graph.nodes.flatMap((node) => {
    const bounds = box(node);
    if (
      node.kind !== 'group' ||
      node.architecture?.family !== 'ddd' ||
      node.architecture.role !== 'aggregate' ||
      node.size.width < 400
    )
      return [bounds];
    // The heading occupies the left 44%, the type badge the last 128px.
    // Keep the middle open for members to connect outside their boundary.
    return [
      { ...bounds, right: node.position.x + node.size.width * 0.44 + 8 },
      { ...bounds, left: node.position.x + node.size.width - 128 },
    ];
  });
  const rows = new Set(cards.flatMap((r) => [r.top - 26, r.bottom + 26]));
  for (const node of graph.nodes)
    if (node.kind === 'group') {
      // The last row of members can put a candidate directly on the border.
      rows.delete(node.position.y + node.size.height);
      rows.add(node.position.y - 56);
      rows.add(node.position.y + node.size.height + 32);
      rows.add(node.position.y + node.size.height + 86);
    }
  const badges: Box[] = [];
  const used: Segment[] = [];
  const routes: EdgeRoute[] = [];
  for (const edge of edges) {
    const source = nodes.get(edge.source.node),
      target = nodes.get(edge.target.node);
    if (
      !source ||
      !target ||
      source.ports.find((p) => p.id === edge.source.port)?.side !== 'right' ||
      target.ports.find((p) => p.id === edge.target.port)?.side !== 'left'
    )
      continue;
    const start = portPosition(source, edge.source.port),
      end = portPosition(target, edge.target.port);
    const parent = target.parentId && nodes.get(target.parentId);
    const entryX = parent && end.x - parent.position.x < 42 ? parent.position.x : end.x;
    const width = Math.min(248, 30 + (edge.label?.length ?? 0) * 8);
    const route = chooseRoute(edge, start, end, entryX, rows, cards, badges, used, width);
    if (!route?.label) continue;
    routes.push(route);
    badges.push(labelBox(route.label.position, width));
    route.points.slice(1).forEach((b, i) => used.push({ a: route.points[i]!, b }));
  }
  cache.set(graph, routes);
  return routes;
}

// Only supply derived geometry to the SDK for drawing or fitting. The
// collaboration bridge must never carry these routes into the next graph.
export function routedEditor(editor: EditorState): EditorState {
  if (editor.routes.length) return editor;
  const routes = domainRoutes(editor.graph);
  return routes.length ? { ...editor, routes } : editor;
}
