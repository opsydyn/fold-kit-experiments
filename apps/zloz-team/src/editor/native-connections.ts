import {
  dddRelationshipKey,
  dddRelationshipRules,
  type EditorEvent,
  type ZlozEdge,
} from '@opsydyn/foldkit-zloz';
import type { ZlozEdgeLabelContext, ZlozConnectionsContext } from '@opsydyn/foldkit-zloz/effect-ui';
import type { Html } from 'effect/ui/html';

const workshopLinkLabels = {
  produces: 'Produces',
  activates: 'Activates',
  triggers: 'Triggers',
} as const;

export function connectionEndpoints(edge: ZlozEdge, source: string, target: string) {
  const meaning = edge.architecture;
  if (meaning?.family === 'ddd' && meaning.scope === 'strategic') {
    const key = dddRelationshipKey(meaning);
    const rule = dddRelationshipRules.find(
      (candidate) => dddRelationshipKey(candidate.architecture) === key,
    );
    if (rule?.direction === 'symmetric') return `${source} and ${target}`;
  }
  return `${source} → ${target}`;
}

export function createConnectionsView<M>(onSelected: (id: string) => M) {
  const button = (
    h: Html.H<M>,
    id: string,
    label: string,
    selected: boolean,
    disabledReason: string | undefined,
  ) =>
    h.button
      .key(id)
      .class('shared-connection')
      .attrs({
        type: 'button',
        'aria-label': label,
        'aria-pressed': selected ? 'true' : 'false',
        title: disabledReason,
      })
      .disabled(disabledReason !== undefined)
      .on('click', onSelected(id))
      .children(label);
  return (context: ZlozConnectionsContext, h: Html.H<M>) =>
    h.div
      .class('shared-connections')
      .attr('data-flow-connections', '')
      .children(
        ...context.entries.map((entry) => {
          const meaning = entry.edge.architecture;
          const verb =
            meaning?.family === 'event-storming' &&
            (meaning.role === 'produces' ||
              meaning.role === 'activates' ||
              meaning.role === 'triggers')
              ? meaning.role
              : null;
          const endpoints = verb
            ? `${entry.sourceLabel} ${verb} ${entry.targetLabel}`
            : connectionEndpoints(entry.edge, entry.sourceLabel, entry.targetLabel);
          const label =
            entry.edge.label && !(verb && entry.edge.label === workshopLinkLabels[verb])
              ? `${entry.edge.label} — ${endpoints}`
              : endpoints;
          return h.lazy(
            button,
            entry.edge.id,
            label,
            entry.selected,
            entry.selectionDisabledReason,
          );
        }),
      );
}

// DDD labels select the shared relationship. Teams has no inline edge rename
// operation. Leave editing and navigation for other notations unchanged.
export function domainLabel<M>(context: ZlozConnectionsContext, send: (e: EditorEvent) => M) {
  const labels = new Map(
    context.entries
      .filter((entry) => entry.edge.architecture?.family === 'ddd')
      .map((entry) => [entry.edge.id, entry]),
  );
  return (
    { edge, readOnly, selected, selectionDisabledReason }: ZlozEdgeLabelContext,
    h: Html.H<M>,
  ) => {
    const entry = labels.get(edge.id);
    if (!entry) return undefined;
    // oxlint-disable-next-line linteffect/no-return-null -- The SDK uses null to suppress its default rename button.
    if (!edge.label) return null;
    const name =
      edge.label + ' — ' + connectionEndpoints(edge, entry.sourceLabel, entry.targetLabel);
    if (readOnly)
      return h.span.class('zloz-ui-edge-label-badge', 'domain-link').children(edge.label);
    return h.button
      .class('zloz-ui-edge-label-badge', 'domain-link')
      .attrs({
        type: 'button',
        'aria-label': name,
        'aria-pressed': selected ? 'true' : 'false',
        title: selectionDisabledReason ?? name,
        'data-flow-context-edge': edge.id,
      })
      .disabled(selectionDisabledReason !== undefined)
      .on('click', send({ type: 'EdgeSelected', id: edge.id, additive: false }))
      .children(edge.label);
  };
}
