import { edgeEndpoints, edgeGeometry, edgeNodes } from './geometry';
import { ZlozError } from './graph';
import type { ZlozEdge, ZlozGraph, ZlozNode, Point } from './types';

/** One SVG path drives both decoration and selection. Undefined suppresses the on-canvas label anchor. */
export type ZlozEdgeGeometry = Readonly<{
  path: string;
  labelPosition: Point | undefined;
}>;
export type ZlozEdgeGeometryContext = Readonly<{
  graph: ZlozGraph;
  edge: ZlozEdge;
  source: Point;
  target: Point;
  route: readonly Point[] | undefined;
  sourceGroup: ZlozNode | undefined;
  targetGroup: ZlozNode | undefined;
  defaultGeometry: ZlozEdgeGeometry;
}>;
/** Pure view policy. Return undefined to retain the authored style/layout/default route. */
export type ZlozEdgeGeometryPolicy = (
  context: ZlozEdgeGeometryContext,
) => ZlozEdgeGeometry | undefined;
export type ZlozEdgeGeometryOptions = Readonly<{
  route?: readonly Point[] | undefined;
  labelPosition?: Point | undefined;
  sourceGroup?: ZlozNode | undefined;
  targetGroup?: ZlozNode | undefined;
  policy?: ZlozEdgeGeometryPolicy | undefined;
}>;

type Resolved = Readonly<{
  source: ZlozNode | undefined;
  target: ZlozNode | undefined;
  route: readonly Point[] | undefined;
  labelPosition: Point | undefined;
  sourceGroup: ZlozNode | undefined;
  targetGroup: ZlozNode | undefined;
  geometry: ZlozEdgeGeometry;
}>;
/**
 * The last built-in geometry of each edge, with what it was computed from. An edge's
 * geometry depends on the edge, its two nodes, its route and the groups hiding its ends,
 * so an edge none of those changed for gets the same object back. A view can then tell by
 * identity that the edge needs no redrawing. A host policy may read anything, so its
 * result is never kept.
 */
const resolved = new WeakMap<ZlozEdge, Resolved>();

/** Resolve once and share the result across rendering, hit testing and label/control placement. */
export function resolveEdgeGeometry(
  graph: ZlozGraph,
  edge: ZlozEdge,
  options: ZlozEdgeGeometryOptions = {},
): ZlozEdgeGeometry {
  if (options.policy) return computeEdgeGeometry(graph, edge, options);
  const { source, target } = edgeNodes(graph, edge);
  const last = resolved.get(edge);
  if (
    last &&
    last.source === source &&
    last.target === target &&
    last.route === options.route &&
    last.labelPosition === options.labelPosition &&
    last.sourceGroup === options.sourceGroup &&
    last.targetGroup === options.targetGroup
  )
    return last.geometry;
  const geometry = computeEdgeGeometry(graph, edge, options);
  resolved.set(edge, {
    source,
    target,
    route: options.route,
    labelPosition: options.labelPosition,
    sourceGroup: options.sourceGroup,
    targetGroup: options.targetGroup,
    geometry,
  });
  return geometry;
}

function computeEdgeGeometry(
  graph: ZlozGraph,
  edge: ZlozEdge,
  options: ZlozEdgeGeometryOptions,
): ZlozEdgeGeometry {
  const groups = { source: options.sourceGroup, target: options.targetGroup };
  const builtIn = edgeGeometry(graph, edge, options.route, groups);
  const routedLabel =
    options.route &&
    !edge.waypoints &&
    edge.pathStyle === undefined &&
    !options.sourceGroup &&
    !options.targetGroup
      ? options.labelPosition
      : undefined;
  const defaultGeometry = checkedGeometry(
    { path: builtIn.path, labelPosition: routedLabel ?? builtIn.center },
    `edge ${edge.id}`,
  );
  if (!options.policy) return defaultGeometry;
  const anchors = edgeEndpoints(graph, edge, groups);
  const geometry =
    options.policy({
      graph,
      edge,
      ...anchors,
      route: options.route,
      sourceGroup: options.sourceGroup,
      targetGroup: options.targetGroup,
      defaultGeometry,
    }) ?? defaultGeometry;
  return checkedGeometry(geometry, `edge ${edge.id}`);
}

/** Shared validation at the host geometry-policy boundary. */
export function checkedGeometry(geometry: ZlozEdgeGeometry, description: string): ZlozEdgeGeometry {
  if (
    !geometry.path.trim() ||
    (geometry.labelPosition &&
      ![geometry.labelPosition.x, geometry.labelPosition.y].every(Number.isFinite))
  )
    throw new ZlozError('invalid-edit', `Invalid geometry for ${description}`);
  return geometry;
}
