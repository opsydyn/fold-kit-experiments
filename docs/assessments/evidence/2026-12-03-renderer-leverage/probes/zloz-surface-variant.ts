/** @module EffectUI */
import { Mount, type View } from 'effect/ui';
import { Html } from 'effect/ui/html';

import type { BrowserInput } from '../../../../../packages/foldkit-zloz/src/browser-input';
import {
  doubleClickZoomFactor,
  type ZlozSelectionMarqueeContext,
  type ZlozZoomAreaMarqueeContext,
} from '../../../../../packages/foldkit-zloz/src/canvas-gestures';
import { resolveConnectionPreview } from '../../../../../packages/foldkit-zloz/src/connection-preview';
import { resolveContextMapRelationship } from '../../../../../packages/foldkit-zloz/src/context-map';
import {
  contextPanelPlacement,
  resolveContextMenu,
} from '../../../../../packages/foldkit-zloz/src/context-menu-context';
import { resolveEdgeGeometry } from '../../../../../packages/foldkit-zloz/src/edge-geometry';
import { connectionDropRadii } from '../../../../../packages/foldkit-zloz/src/edge-presentation';
import {
  nativeAlignmentGuides,
  nativeBackground,
  type NativeAlignmentGuide,
  type NativeBackground,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-canvas-decoration';
import {
  contextMapLabel,
  type ZlozContextMapLabelOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-context-map';
import {
  contextMenu,
  type NativeContextMenuOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-context-menu';
import {
  edgeLabel,
  edgeToolbar,
  type NativeEdgeEditing,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-edge-editing';
import {
  connectionStroke,
  edgeStroke,
  type NativeEdgePresentation,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-edges';
import {
  anchorControls,
  anchorGuides,
  waypointControls,
  type NativePortAnchors,
  type NativeWaypointOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-geometry-controls';
import { surfaceInput } from '../../../../../packages/foldkit-zloz/src/effect-ui-input';
import {
  nodeToolbar,
  type NativeNodeToolbar,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-node-toolbar';
import { portLabels } from '../../../../../packages/foldkit-zloz/src/effect-ui-ports';
import {
  nodeResizeReadout,
  type NativeResizeReadout,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-resize';
import {
  boxBounds,
  portBoundaryPosition,
  portPosition,
} from '../../../../../packages/foldkit-zloz/src/geometry';
import {
  groupsInPaintOrder,
  presentVisibleGraph,
} from '../../../../../packages/foldkit-zloz/src/group-presentation';
import { resolveBoxSelection } from '../../../../../packages/foldkit-zloz/src/selection-preview';
import { zlozThemeStyle, type ZlozTheme } from '../../../../../packages/foldkit-zloz/src/theme';
import type { EditorState, ZlozNode } from '../../../../../packages/foldkit-zloz/src/types';
import {
  viewportItems,
  type ZlozViewportCulling,
} from '../../../../../packages/foldkit-zloz/src/viewport-culling';
import {
  resolveEdgeWaypointControls,
  waypointLabelPosition,
} from '../../../../../packages/foldkit-zloz/src/waypoint-controls';
import { resolveEdgeWaypointPreview } from '../../../../../packages/foldkit-zloz/src/waypoint-interaction';
import { nodeView, type NativeNodeOptions } from './zloz-nodes-variant';

export { aggregateView } from '../../../../../packages/foldkit-zloz/src/effect-ui-aggregate';
export {
  auditComparisonControls,
  auditEditionSelect,
  auditFindingButton,
  auditFindingFilter,
  dddAuditControls,
  dddAuditFindingButton,
  type AuditParts,
  type ZlozAuditComparisonViewOptions,
  type ZlozDddAuditViewOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-audit';
export {
  canvasHelpContext,
  canvasStatusContext,
} from '../../../../../packages/foldkit-zloz/src/canvas-accessibility';
export type {
  ZlozCanvasHelpContext,
  ZlozCanvasStatusContext,
  ZlozWheelNavigation,
} from '../../../../../packages/foldkit-zloz/src/canvas-accessibility';
export {
  resolveConnectionList,
  toolbarControl,
} from '../../../../../packages/foldkit-zloz/src/connections';
export type { ZlozConnectionsContext } from '../../../../../packages/foldkit-zloz/src/connections';
export { visuallyHidden } from '../../../../../packages/foldkit-zloz/src/diagnostics';
export { presentVisibleGraph } from '../../../../../packages/foldkit-zloz/src/group-presentation';
export { BrowserInput } from '../../../../../packages/foldkit-zloz/src/browser-input';
export type {
  NativeAlignmentGuide,
  NativeBackground,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-canvas-decoration';
export type {
  ZlozAlignmentGuideContext,
  ZlozBackgroundRenderContext,
} from '../../../../../packages/foldkit-zloz/src/canvas-decoration';
export type {
  ZlozSelectionMarqueeContext,
  ZlozZoomAreaMarqueeContext,
} from '../../../../../packages/foldkit-zloz/src/canvas-gestures';
export {
  viewportControlActions,
  type ZlozViewportActions,
  type ZlozViewportControl,
} from '../../../../../packages/foldkit-zloz/src/viewport-controls';

export { surfaceInput } from '../../../../../packages/foldkit-zloz/src/effect-ui-input';
export {
  contextMenu,
  type NativeContextMenuOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-context-menu';
export type { ZlozContextMenuContext } from '../../../../../packages/foldkit-zloz/src/context-menu';
export {
  endpointField,
  type NativeEndpointFieldOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-endpoints';
export {
  edgeToolbarContent,
  type NativeEdgeToolbarOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-edge-toolbar';
export type { ZlozEdgeToolbarContext } from '../../../../../packages/foldkit-zloz/src/edge-toolbar';
export {
  edgeLabelControls,
  type EdgeLabelDesign,
  type NativeEdgeEditing,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-edge-editing';
export type { NativeEdgePresentation } from '../../../../../packages/foldkit-zloz/src/effect-ui-edges';
export type {
  ZlozConnectionRenderContext,
  ZlozEdgeAppearance,
  ZlozEdgeRenderContext,
} from '../../../../../packages/foldkit-zloz/src/edge-presentation';
export type {
  ZlozEdgeLabelContext,
  ZlozEdgeLabelEditorContext,
} from '../../../../../packages/foldkit-zloz/src/edge-label';
export {
  portControlReasonId,
  portPositionInput,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-port-inspector';
export {
  portAdditionContext,
  portInspectorContext,
} from '../../../../../packages/foldkit-zloz/src/port-inspector';
export type {
  ZlozPortControlContext,
  ZlozPortInspectorEntry,
} from '../../../../../packages/foldkit-zloz/src/port-inspector';
export {
  portPositionDraft,
  portPositionEditorContext,
  portPositionFromDraft,
  updatePortPositionDraft,
} from '../../../../../packages/foldkit-zloz/src/port-position-editor';
export type {
  ZlozPortPositionDraft,
  ZlozPortPositionDraftChange,
} from '../../../../../packages/foldkit-zloz/src/port-position-editor';
export {
  dddRelationshipControls,
  dddRelationshipPatternSelect,
  dddUpstreamRole,
  dddDownstreamRoleSelect,
  dddRelationshipStatus,
  dddRelationshipReasons,
  type ZlozDddRelationshipControlsParts,
  type ZlozDddRelationshipControlsViewOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-ddd-relationship-controls';
export {
  eventStormingRelationshipControls,
  eventStormingRelationshipSelect,
  eventStormingRelationshipInference,
  eventStormingRelationshipStatus,
  eventStormingRelationshipReasons,
  type ZlozRelationshipTextOptions,
  type ZlozEventStormingRelationshipControlsParts,
  type ZlozEventStormingRelationshipControlsViewOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-relationship-controls';
export {
  workshopControls,
  workshopSelect,
  workshopStatusButton,
  type ZlozWorkshopParts,
  type ZlozWorkshopViewOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-workshop-controls';
export { viewportControl } from '../../../../../packages/foldkit-zloz/src/effect-ui-viewport-control';
export {
  groupClipboardV3,
  groupInspectorV3,
  groupSurfaceV3,
  type GroupSurfaceOptionsV3,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-group';

export type {
  NativePortControl,
  NativeSocketContext,
  NativePortLabelRenderer,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-ports';
export type { NativePortAnchors } from '../../../../../packages/foldkit-zloz/src/effect-ui-geometry-controls';
export type {
  ZlozPortLabelContext,
  ZlozPortLabelOptions,
} from '../../../../../packages/foldkit-zloz/src/port-label-presentation';
export type { ZlozPortAnchorHandleContext } from '../../../../../packages/foldkit-zloz/src/port-anchor-presentation';
export type { ZlozPortAnchorGuideContext } from '../../../../../packages/foldkit-zloz/src/port-anchor-guides';
export type {
  NativeGroupHeader,
  NativeNodeShell,
  NativeNodeShellContext,
} from './zloz-nodes-variant';
export type {
  NativeNotationContext,
  NativeNotationParts,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-notation';
export type { ZlozNodeToolbarContext } from '../../../../../packages/foldkit-zloz/src/node-toolbar-layout';
export type { NativeNodeToolbar } from '../../../../../packages/foldkit-zloz/src/effect-ui-node-toolbar';
export type { ZlozViewportCulling } from '../../../../../packages/foldkit-zloz/src/viewport-culling';

export type GraphSurfaceOptions<Message> = NativeNodeOptions<Message> &
  NativeEdgePresentation<Message> &
  Readonly<{
    id: string;
    label: string;
    onInput: (event: BrowserInput) => Message;
    wheelNavigation?: 'off' | 'zoom' | 'pan';
    /** Background double-click zoom. True uses 1.25. A custom factor must exceed 1. */
    doubleClickZoom?: boolean | number;
    spaceToPan?: boolean;
    middleButtonPan?: boolean;
    /** Pan near the canvas boundary while dragging nodes or connections. */
    autoPan?: boolean;
    /** Keep pointer coordinates relative to the surface's position at pointer down. */
    stablePointerOrigin?: boolean;
    /** Show pending node highlights during box selection. Defaults to true. */
    selectionPreviewHighlights?: boolean;
    /** Customize the decorative box. Undefined uses the default and null hides it. */
    renderSelectionMarquee?:
      | ((
          context: ZlozSelectionMarqueeContext,
          h: Html.H<Message>,
        ) => View.Content<Message> | null | undefined)
      | undefined;
    /** Customize the decorative camera box. Undefined uses the default and null hides it. */
    renderZoomAreaMarquee?: (
      context: ZlozZoomAreaMarqueeContext,
      h: Html.H<Message>,
    ) => View.Content<Message> | null | undefined;
    dropRadius?: number;
    /** Defaults to the creation radius. Zero requires an exact reconnection target. */
    reconnectionDropRadius?: number | undefined;
    reconnect?: boolean;
    /** Show size during a resize or while a single expanded group is selected. */
    resizeReadout?: boolean;
    renderResizeReadout?: NativeResizeReadout<Message> | undefined;
    /** Defaults to the architecture notation setting. */
    contextMapPresentation?: boolean;
    contextMapLabelOptions?: ZlozContextMapLabelOptions<Message>;
    portAnchors?: NativePortAnchors<Message> | undefined;
    edgeWaypoints?: NativeWaypointOptions<Message> | undefined;
    nodeToolbar?: NativeNodeToolbar<Message> | undefined;
    /** Enable on-canvas edge labels and optionally the selected-edge toolbar. */
    edgeEditing?: NativeEdgeEditing<Message>;
    /** Enable context actions from secondary click or the keyboard. */
    contextActions?: Omit<NativeContextMenuOptions<Message>, 'id'> &
      Readonly<{ measurements?: boolean }>;
    theme?: ZlozTheme;
    worldOverlay?: View.Content<Message> | null;
    /** Render a world layer against the same visible scene used for drawing and input. */
    renderWorldOverlay?: (
      visibleNodes: readonly ZlozNode[],
      h: Html.H<Message>,
      context: Pick<EditorState, 'viewport' | 'surface' | 'readOnly'>,
    ) => View.Content<Message> | null | undefined;
    pinchZoom?: boolean;
    viewportCulling?: ZlozViewportCulling;
    background?: NativeBackground<Message>;
    alignmentGuides?: boolean;
    renderAlignmentGuide?: NativeAlignmentGuide<Message> | undefined;
  }>;

const reconnectOffset = {
  left: [-24, 0],
  right: [24, 0],
  top: [0, -24],
  bottom: [0, 24],
} as const;

/** Render a native Effect UI graph surface while the host owns all editor state and policy. */
export function graphSurface<Message>(
  h: Html.H<Message>,
  editor: EditorState,
  options: GraphSurfaceOptions<Message>,
) {
  const { id, label, descriptionId, onInput, policy } = options;
  const { connectionDropRadius, reconnectionDropRadius } = connectionDropRadii(
    options.dropRadius,
    options.reconnectionDropRadius,
  );
  const svg = (tag: string) => new Html.Element<Message>(tag);
  const scene = presentVisibleGraph(editor);
  const worldOverlay = options.renderWorldOverlay
    ? options.renderWorldOverlay(scene.nodes, h, {
        viewport: editor.viewport,
        surface: editor.surface,
        readOnly: editor.readOnly,
      })
    : options.worldOverlay;
  const context = options.contextActions
    ? resolveContextMenu(
        editor,
        { measurements: options.contextActions.measurements !== false },
        policy?.canDelete,
        policy?.canResizeNode,
      )
    : undefined;
  const routes = new Map(editor.routes.map((route) => [route.id, route]));
  const canvas = viewportItems(
    editor,
    scene,
    routes,
    Boolean(options.edgeGeometry || options.renderEdge || options.edgeEditing?.renderLabel),
    options.viewportCulling,
  );
  const nodes = [
    ...groupsInPaintOrder(canvas.nodes),
    ...canvas.nodes.filter((node) => node.kind !== 'group'),
  ];
  const preview = resolveConnectionPreview(editor, options.connectionGeometry);
  const selection =
    editor.gesture.type === 'box-selection'
      ? resolveBoxSelection(editor, editor.gesture, scene.nodes, policy?.canSelectNode)
      : undefined;
  const selecting = new Set(
    options.selectionPreviewHighlights === false ? undefined : selection?.previewNodeIds,
  );
  const zoomArea =
    editor.gesture.type === 'zoom-area'
      ? {
          bounds: boxBounds(editor.gesture.origin, editor.gesture.point),
          viewport: editor.viewport,
        }
      : null;
  const doubleClickFactor = doubleClickZoomFactor(options.doubleClickZoom);
  const marker = `${id}-arrow`;
  const waypointPreview = options.edgeWaypoints ? resolveEdgeWaypointPreview(editor, policy) : null;
  const waypointEdge = editor.selectedEdges.length === 1 ? editor.selectedEdges[0] : undefined;
  const indexById = surfaceConfig.indexed
    ? new Map(editor.graph.nodes.map((node) => [node.id, node]))
    : undefined;
  const nodeById = surfaceConfig.edgeLazy
    ? new Map(editor.graph.nodes.map((node) => [node.id, node]))
    : undefined;
  const edgeViews = canvas.edges.map((stored) => {
    if (nodeById) {
      const path = h.lazy(
        edgeMemo<Message>,
        `edge:${stored.id}`,
        stored,
        nodeById.get(stored.source.node),
        nodeById.get(stored.target.node),
        editor.selectedEdges.includes(stored.id),
        marker,
        options.edgeAppearance,
        options.renderEdge,
      ) as any;
      return {
        path,
        label: null,
        position: undefined,
        edge: stored,
        selectionDisabledReason: undefined,
      } as any;
    }
    const edge =
      waypointPreview?.type === 'allowed' && waypointPreview.edge.id === stored.id
        ? waypointPreview.edge
        : stored;
    const route = routes.get(edge.id);
    // PROBE VARIANT: `indexed` resolves the two endpoints by a Map and hands geometry a
    // two-node graph, so edgeEndpoints' linear scans (geometry.ts:250-251) are short. No memo.
    const geometry = resolveEdgeGeometry(
      indexById
        ? ({
            nodes: [indexById.get(edge.source.node), indexById.get(edge.target.node)],
            edges: [edge],
          } as any)
        : editor.graph,
      edge,
      {
        policy: options.edgeGeometry,
        route: route?.points,
        labelPosition: route?.label?.position,
        sourceGroup: scene.hiddenBy.get(edge.source.node),
        targetGroup: scene.hiddenBy.get(edge.target.node),
      },
    );
    const relationship =
      (options.contextMapPresentation ?? options.architectureNotation)
        ? resolveContextMapRelationship(editor.graph, edge)
        : null;
    const position = geometry.labelPosition;
    const selected = editor.selectedEdges.includes(edge.id);
    const path = edgeStroke(
      h,
      edge,
      geometry,
      selected,
      relationship && relationship.direction !== 'directed' ? '' : `url(#${marker})`,
      relationship,
      options,
    );
    const selectionDisabledReason = options.edgeEditing
      ? (policy?.canSelectEdge?.(stored, editor.graph) ?? undefined)
      : undefined;
    const displayedLabel =
      position &&
      options.edgeWaypoints &&
      !editor.readOnly &&
      waypointEdge === edge.id &&
      !scene.hiddenBy.has(edge.source.node) &&
      !scene.hiddenBy.has(edge.target.node)
        ? waypointLabelPosition(
            edge,
            position,
            editor.viewport.zoom,
            options.edgeWaypoints.labelOffset,
          )
        : position;
    const editing = options.edgeEditing;
    const relationshipLabel =
      relationship && displayedLabel
        ? contextMapLabel(
            h,
            relationship,
            editing ? undefined : displayedLabel,
            options.contextMapLabelOptions,
            editing
              ? {
                  reason:
                    selectionDisabledReason ?? (editor.readOnly ? 'Read-only diagram' : undefined),
                  edit: () => editing.onEdit({ type: 'EdgeLabelEditingStarted', id: edge.id }),
                }
              : undefined,
          )
        : null;
    const label =
      options.edgeEditing && displayedLabel
        ? edgeLabel(
            h,
            {
              edge,
              labelPosition: displayedLabel,
              description: `${edge.source.node}:${edge.source.port} → ${edge.target.node}:${edge.target.port}`,
              selected,
              readOnly: editor.readOnly,
              selectionDisabledReason,
            },
            editor,
            options.edgeEditing,
            relationshipLabel,
          )
        : (relationshipLabel ??
          (edge.label && displayedLabel
            ? h.span
                .key(`label:${edge.id}`)
                .class('zloz-ui-edge-label')
                .style({ left: `${displayedLabel.x}px`, top: `${displayedLabel.y}px` })
                .children(edge.label)
            : null));
    return { path, label, position, edge, selectionDisabledReason };
  });
  const waypoint =
    options.edgeWaypoints &&
    !editor.readOnly &&
    waypointEdge !== undefined &&
    scene.edges.some(({ id }) => id === waypointEdge)
      ? resolveEdgeWaypointControls(editor, waypointEdge, policy)
      : null;
  const reconnectPoints =
    options.reconnect && !editor.readOnly
      ? scene.edges
          .filter((edge) => editor.selectedEdges.includes(edge.id))
          .flatMap((edge) =>
            (['source', 'target'] as const).flatMap((end) => {
              const endpoint = edge[end];
              if (
                policy?.canReconnect?.(edge, end, editor.graph) ||
                scene.hiddenBy.has(endpoint.node)
              )
                return [];
              const node = scene.nodes.find(({ id }) => id === endpoint.node);
              const port = node?.ports.find(({ id }) => id === endpoint.port);
              if (!node || !port) return [];
              const point = portBoundaryPosition(node, port.id);
              const [x, y] = reconnectOffset[port.side];
              return [{ edge, end, x: point.x + x, y: point.y + y }];
            }),
          )
      : [];
  const handles = reconnectPoints.map(({ edge, end, x, y }) =>
    svg('circle')
      .key(`reconnect:${edge.id}:${end}`)
      .class('zloz-ui-reconnect')
      .attr('data-flow-reconnect', edge.id)
      .attr('data-flow-edge-end', end)
      .attr('cx', String(x))
      .attr('cy', String(y))
      .attr('r', '9')
      .children(),
  );
  const toolbarEdge =
    options.edgeEditing?.toolbar &&
    waypointEdge !== undefined &&
    !editor.readOnly &&
    editor.gesture.type === 'idle' &&
    !editor.connection &&
    !editor.context &&
    !editor.edgeLabelDraft
      ? edgeViews.find(
          ({ edge, selectionDisabledReason }) =>
            edge.id === waypointEdge && selectionDisabledReason === undefined,
        )
      : undefined;
  return h.div
    .key(id)
    .id(`${id}-surface`)
    .class('zloz-ui-surface')
    .attr('role', 'region')
    .attr('aria-label', label)
    .attr('aria-describedby', descriptionId)
    .attr('tabindex', '0')
    .attr('data-flow-surface', id)
    .attr('data-flow-native-background', options.background?.type)
    .attr('data-flow-context-actions', String(options.contextActions !== undefined))
    .attr('data-flow-readonly', String(editor.readOnly))
    .attr('data-flow-connection-mode', editor.connectionMode ?? 'strict')
    .attr('data-flow-connection-drop-radius', String(connectionDropRadius))
    .attr('data-flow-reconnection-drop-radius', String(reconnectionDropRadius))
    .attr('data-flow-wheel-navigation', options.wheelNavigation ?? 'off')
    .attr('data-flow-double-click-zoom', doubleClickFactor?.toString())
    .attr('data-flow-space-to-pan', String(options.spaceToPan === true))
    .attr('data-flow-middle-button-pan', String(options.middleButtonPan === true))
    .attr('data-flow-auto-pan', String(options.autoPan === true))
    .attr('data-flow-stable-pointer-origin', String(options.stablePointerOrigin === true))
    .attr('data-flow-gesture', editor.gesture.type)
    .attr('data-flow-pinch-zoom', String(options.pinchZoom ?? true))
    .attr('data-flow-grid-snap', String(editor.snapToGrid))
    .attr('data-flow-grid-spacing', String(editor.gridSpacing))
    .attr(
      'data-flow-anchor-keyboard-targets',
      String(options.portAnchors?.keyboardTargets === true),
    )
    .attr('data-flow-port-anchor-snap-bypass', options.portAnchors?.snapBypass)
    .attr('data-flow-selection-mode', String(editor.selectionMode))
    .attr('data-flow-zoom-area-mode', String(Boolean(editor.zoomAreaMode)))
    .attr(
      'data-flow-fit-animation',
      editor.fitViewTransition.type === 'fitting' ? String(editor.fitViewTransition.id) : '',
    )
    .style(zlozThemeStyle(options.theme ?? {}))
    .onMount(Mount.map(surfaceInput(), onInput))
    .children(
      options.background ? nativeBackground(h, editor, id, options.background) : null,
      h.div
        .class('zloz-ui-world')
        .style({
          transform: `translate(${editor.viewport.x}px, ${editor.viewport.y}px) scale(${editor.viewport.zoom})`,
        })
        .children(
          svg('svg')
            .class('zloz-ui-edges')
            .attr('aria-hidden', 'true')
            .children(
              svg('defs').children(
                svg('marker')
                  .id(marker)
                  .attr('viewBox', '0 0 10 10')
                  .attr('refX', '9')
                  .attr('refY', '5')
                  .attr('markerWidth', '6')
                  .attr('markerHeight', '6')
                  .attr('orient', 'auto')
                  .children(svg('path').attr('d', 'M 0 0 L 10 5 L 0 10 Z').children()),
              ),
              ...edgeViews.map(({ path }) => path),
              ...(options.alignmentGuides
                ? nativeAlignmentGuides(h, editor, options.renderAlignmentGuide)
                : []),
              connectionStroke(h, preview, options),
            ),
          ...nodes.map((node) => nodeView(h, editor, options, node, selecting.has(node.id), id)),
          ...(worldOverlay
            ? [
                h.div
                  .key('world-overlay')
                  .attr('data-flow-world-overlay', '')
                  .style({ pointerEvents: 'none' })
                  .children(worldOverlay),
              ]
            : []),
          ...edgeViews.flatMap(({ label }) => (label ? [label] : [])),
          options.portAnchors?.guides
            ? anchorGuides(h, editor, nodes, policy, options.portAnchors.renderGuide)
            : null,
          ...portLabels(h, nodes, options),
          ...(options.portAnchors
            ? anchorControls(h, editor, nodes, policy, options.portAnchors)
            : []),
          waypoint && options.edgeWaypoints
            ? waypointControls(h, waypoint, options.edgeWaypoints)
            : null,
          ...(handles.length > 0
            ? [
                svg('svg')
                  .key('reconnect')
                  .class('zloz-ui-handles')
                  .attr('aria-hidden', 'true')
                  .children(...handles),
              ]
            : []),
          selection
            ? gestureMarquee(
                h,
                'selection',
                selection.bounds,
                options.renderSelectionMarquee?.(
                  { ...selection, match: editor.boxSelectionMatch, viewport: editor.viewport },
                  h,
                ),
              )
            : null,
          zoomArea
            ? gestureMarquee(
                h,
                'zoom-area',
                zoomArea.bounds,
                options.renderZoomAreaMarquee?.(zoomArea, h),
              )
            : null,
        ),
      options.nodeToolbar ? nodeToolbar(h, editor, nodes, policy, options.nodeToolbar) : null,
      toolbarEdge?.position && options.edgeEditing
        ? edgeToolbar(
            h,
            id,
            editor,
            toolbarEdge.edge,
            toolbarEdge.position,
            reconnectPoints,
            policy,
            options.edgeEditing,
          )
        : null,
      context && options.contextActions
        ? h.div
            .key(
              `context:${context.kind}:${context.kind === 'node' ? context.node.id : context.edge.id}`,
            )
            .class('zloz-ui-context-panel')
            .attr('role', 'group')
            .attr(
              'aria-label',
              context.kind === 'node' ? 'Node context actions' : 'Edge context actions',
            )
            .attr('data-flow-context-panel', '')
            .attr('data-flow-no-drag', '')
            .attr('tabindex', '-1')
            .style(contextPanelPlacement(context))
            .children(contextMenu(h, context, { ...options.contextActions, id }))
        : null,
      options.resizeHandles && options.resizeReadout !== false
        ? nodeResizeReadout(h, editor, nodes, options.renderResizeReadout)
        : null,
    );
}

function gestureMarquee<Message>(
  h: Html.H<Message>,
  kind: 'selection' | 'zoom-area',
  bounds: ZlozZoomAreaMarqueeContext['bounds'],
  content: View.Content<Message> | null | undefined,
) {
  // oxlint-disable-next-line linteffect/no-return-null -- An Effect UI view returns null to render nothing.
  if (content === null) return null;
  return h.div
    .key(kind)
    .class(
      'zloz-ui-marquee',
      kind === 'selection' ? 'zloz-ui-selection' : '',
      content === undefined ? 'zloz-ui-marquee--default' : '',
    )
    .attr(`data-flow-${kind}-box`, '')
    .attr('aria-hidden', 'true')
    .style({
      left: `${bounds.left}px`,
      top: `${bounds.top}px`,
      width: `${bounds.right - bounds.left}px`,
      height: `${bounds.bottom - bounds.top}px`,
    })
    .children(content);
}

export {
  pngReview,
  svgReview,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-export-review';
export {
  zlozLightTheme,
  zlozDarkTheme,
  zlozThemeStyle,
} from '../../../../../packages/foldkit-zloz/src/theme';
export type { ZlozColorScheme, ZlozTheme } from '../../../../../packages/foldkit-zloz/src/theme';
export { resolveZlozDiagnostics } from '../../../../../packages/foldkit-zloz/src/diagnostics';
export type { ZlozDiagnostics } from '../../../../../packages/foldkit-zloz/src/diagnostics';
export {
  modellingPatchAcknowledgement,
  modellingPatchApply,
  modellingPatchReview,
  type ZlozModellingPatchReviewParts,
  type ZlozModellingPatchReviewViewOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-patch-review';

export {
  historyComparisonV2,
  historyGhosts,
  historyGhostsV2,
  historyMinimap,
  type NativeHistoryGhostArtwork,
  type ZlozHistoryGhostOptionsV2,
  type ZlozHistoryPresentationViewOptionsV2,
  type ZlozHistoryPresentationPartsV2,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-history';

export {
  historyChangeButton,
  historyChangeButtonV2,
  historyChangeFilter,
  historyChangeNavigator,
  historyChangeNavigatorV2,
  historyChangeReason,
  historyChangeStatus,
  type ZlozHistoryChangeNavigatorHandlers,
  type ZlozHistoryChangeNavigatorHandlersV2,
  type ZlozHistoryChangeNavigatorParts,
  type ZlozHistoryChangeNavigatorPartsV2,
  type ZlozHistoryChangeNavigatorViewOptions,
  type ZlozHistoryChangeNavigatorViewOptionsV2,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-history-navigation';

export {
  placementAction,
  placementHost,
  placementPalette,
  placementPaletteEntry,
  placementPreview,
  type ZlozPaletteViewOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-placement';
export { bindPlacementInput } from '../../../../../packages/foldkit-zloz/src/bind-placement-input';

export {
  groupHeaderMeasurementProbe,
  labelMeasurementProbe,
  type ZlozBoxMeasurementOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-measurement';

export type { ZlozResizeReadoutContext } from '../../../../../packages/foldkit-zloz/src/resize-readout';

export {
  playbackControl,
  playbackControls,
  playbackReason,
  playbackStatus,
  editionScrubber,
  editionScrubberInput,
  editionScrubberReadout,
  editionScrubberReason,
  editionSeekButton,
  type ZlozPlaybackTextOptions,
  type ZlozPlaybackControlsParts,
  type ZlozPlaybackControlsViewOptions,
  type ZlozEditionScrubberParts,
  type ZlozEditionScrubberViewOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-playback';

export {
  historyBaselineSelect,
  historyComparisonControls,
  historyComparisonReason,
  historyComparisonStatus,
  historyGhostToggle,
  type ZlozHistoryComparisonControlsParts,
  type ZlozHistoryComparisonControlsViewOptions,
  type ZlozHistoryComparisonTextOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-history-comparison';

export {
  contextMapConnector,
  contextMapLabel,
  contextMapParticipant,
  type ZlozContextMapConnectorOptions,
  type ZlozContextMapLabelParts,
  type ZlozContextMapLabelOptions,
  type ZlozContextMapParticipantOptions,
} from '../../../../../packages/foldkit-zloz/src/effect-ui-context-map';

// ---- PROBE VARIANT (not repository code) --------------------------------------------
// One h.lazy per edge keyed on the edge id; geometry is resolved inside the memo from the
// two endpoint nodes. Valid for the probe fixture only (no routes, labels, groups, policy).
export const surfaceConfig = { edgeLazy: false, indexed: false };
function edgeMemo<M>(
  h: Html.H<M>,
  _key: string,
  edge: any,
  source: any,
  target: any,
  selected: boolean,
  marker: string,
  edgeAppearance: any,
  renderEdge: any,
) {
  const geometry = resolveEdgeGeometry({ nodes: [source, target], edges: [edge] } as any, edge, {});
  return edgeStroke(h, edge, geometry, selected, `url(#${marker})`, null, {
    edgeAppearance,
    renderEdge,
  });
}
