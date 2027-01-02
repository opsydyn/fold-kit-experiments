import { resolveEdgeReconnection, resolveConnectionCreation } from '@opsydyn/foldkit-zloz';
import type { resolveZlozDiagnostics } from '@opsydyn/foldkit-zloz/effect-ui';
import type { Html } from 'effect/ui/html';

import { alchemyReviewPanel } from './alchemy-review';
import { workbenchPolicy } from './editor-policy';
import { exportReviewPanel } from './export-review';
import type { Message } from './message';
import type { Model } from './model';
import { nativeDddInspector } from './native-ddd-inspector';
import { nativeConnectionCreation, nativeSelectedConnection } from './native-endpoints';
import { nativeHistory } from './native-history';
import { nativeC4MappingReview, nativeMappingReview } from './native-mapping-reviews';
import { nativeMermaidExport } from './native-mermaid-export';
import { nativePolicies } from './native-policies';
import { nativePortInspector } from './native-port-inspector';
import { nativePortSettings } from './native-port-settings';
import { nativeAppearanceSettings, nativeDiagnosticSettings } from './native-settings';
import { nativeWorkshopInspector } from './native-workshop-inspector';
import { packetReaderPanel } from './packet-reader';
import { patchWorkbenchPanel } from './patch-review';
import { workbenchPngReview } from './png-review';
import { workbenchSvgReview } from './svg-review';
export { update } from './update';
export { alchemyReviewCanvas } from './alchemy-review';
export { packetReviewActive, packetReviewCanvas } from './packet-reader';
export { receiptReviewCanvas } from './receipt-review';

export function panels<M>(
  workingModel: Model,
  model: Model,
  h: Html.H<M>,
  send: (message: Message) => M,
  diagnostics: ReturnType<typeof resolveZlozDiagnostics>,
) {
  const modelId = model.modelIdentity.id;
  const epoch = model.modelEpoch;
  const policy = workbenchPolicy(model);
  const hasDddNodes = model.editor.graph.nodes.some((node) => node.architecture?.family === 'ddd');
  const selectedEdge = model.editor.graph.edges.find((edge) =>
    model.editor.selectedEdges.includes(edge.id),
  );
  const showWorkshopInspector =
    model.sidebarSection === 'inspect' &&
    model.editor.graph.nodes.some((node) => node.architecture?.family === 'event-storming');
  const endpointScope = { modelId, epoch, queries: model.portChooserQueries };
  const endpointFields =
    selectedEdge &&
    !model.minimalMode &&
    model.sidebarSection === 'inspect' &&
    !model.sidebarCollapsed
      ? (['source', 'target'] as const).flatMap((end) => {
          const field = resolveEdgeReconnection(model.editor, selectedEdge.id, end, policy);
          return field ? [field] : [];
        })
      : [];
  return {
    alchemy:
      model.sidebarSection === 'alchemy'
        ? [alchemyReviewPanel(h, model, 'architecture-effect-ui', 'domain-review', send)]
        : [],
    review: model.sidebarSection === 'review' ? [packetReaderPanel(model, h, send)] : [],
    patch: patchWorkbenchPanel(model, h, send),
    history:
      model.sidebarSection === 'history'
        ? [nativeHistory(h, workingModel, 'architecture-effect-ui', 'history', send)]
        : [],
    png:
      model.sidebarSection === 'png' && !model.sidebarCollapsed
        ? [
            exportReviewPanel(
              h,
              {
                kind: 'png',
                controls: workbenchPngReview(model),
                custom: model.customPngReview,
                retained: model.retainedPngLayout,
                hasRoutes: model.editor.routes.length > 0,
                downloadProtected: model.protectPngDownloads,
                reviewing: model.historyReview !== null,
                diagnostics,
              },
              send,
            ),
          ]
        : [],
    svg:
      model.sidebarSection === 'svg' && !model.sidebarCollapsed
        ? [
            exportReviewPanel(
              h,
              {
                kind: 'svg',
                controls: workbenchSvgReview(model),
                custom: model.customSvgReview,
                retained: model.retainedSvgLayout,
                hasRoutes: model.editor.routes.length > 0,
                downloadProtected: model.protectSvgDownloads,
                reviewing: model.historyReview !== null,
                diagnostics,
              },
              send,
            ),
          ]
        : [],
    appearance:
      model.sidebarSection === 'appearance' && !model.sidebarCollapsed
        ? [
            nativeAppearanceSettings(
              h,
              model,
              'architecture-effect-ui',
              'appearance-settings',
              send,
            ),
          ]
        : [],
    ports: [nativePortSettings(h, model, 'architecture-effect-ui', 'port-settings', send)],
    policies: [nativePolicies(h, model, 'architecture-effect-ui', 'policies', send)],
    c4mapping:
      model.sidebarSection === 'c4mapping'
        ? [nativeC4MappingReview(h, model, 'architecture-effect-ui', 'c4-mapping-review', send)]
        : [],
    mapping:
      model.sidebarSection === 'mapping'
        ? [nativeMappingReview(h, model, 'architecture-effect-ui', 'mapping-review', send)]
        : [],
    inspect: [
      ...(showWorkshopInspector
        ? [nativeWorkshopInspector(h, model, 'architecture-effect-ui', 'workshop-inspector', send)]
        : []),
      ...(hasDddNodes && model.sidebarSection === 'inspect'
        ? [
            nativeDddInspector(
              h,
              model,
              'architecture-effect-ui',
              'ddd-relationship-inspector',
              send,
            ),
          ]
        : []),
      ...(!model.minimalMode && selectedEdge
        ? [
            nativeSelectedConnection(
              h,
              {
                ...endpointScope,
                fields: endpointFields,
                edge: selectedEdge,
                readOnly: model.editor.readOnly,
                reviewing: model.historyReview !== null,
              },
              'architecture-effect-ui',
              'connection-endpoints',
              send,
            ),
          ]
        : []),
      nativePortInspector(h, model, 'architecture-effect-ui', 'port-inspector', send),
    ],
    diagnostics:
      model.sidebarSection === 'diagnostics' && !model.sidebarCollapsed
        ? [
            nativeDiagnosticSettings(
              h,
              { ...model, busy: model.editor.gesture.type !== 'idle' },
              'architecture-effect-ui',
              'diagnostic-settings',
              send,
            ),
          ]
        : [],
    export:
      model.sidebarSection === 'export' && model.mermaidPreviewOpen
        ? [nativeMermaidExport(h, model, 'architecture-effect-ui', 'mermaid-export', send)]
        : [],
  };
}

export function creation<M>(model: Model, h: Html.H<M>, send: (message: Message) => M) {
  const endpointScope = {
    modelId: model.modelIdentity.id,
    epoch: model.modelEpoch,
    queries: model.portChooserQueries,
  };
  return model.sidebarSection === 'ports' && !model.sidebarCollapsed
    ? nativeConnectionCreation(
        h,
        {
          ...endpointScope,
          context: resolveConnectionCreation(model.editor, workbenchPolicy(model)),
        },
        'architecture-effect-ui',
        'connection-creation',
        send,
      )
    : null;
}
