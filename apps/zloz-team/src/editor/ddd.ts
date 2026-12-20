import {
  architectureNodePresets,
  createArchitectureNode,
  dddRelationshipKey,
  dddRelationshipRules,
  resolveConnectionCreation,
  resolveDddRelationship,
  type EditorState,
  type ZlozGraph,
  type ZlozNode,
} from '@opsydyn/foldkit-zloz';
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';

import type { TeamIcon } from '../appearance/icons';
import { nextPosition, overlaps } from './placement';

export const Role = Schema.Literals([
  'bounded-context',
  'aggregate',
  'aggregate-root',
  'entity',
  'value-object',
  'domain-event',
  'domain-service',
  'repository',
  'read-model',
]);
export type Role = typeof Role.Type;
export const Subdomain = Schema.Literals(['', 'core', 'supporting', 'generic']);
export type Subdomain = typeof Subdomain.Type;
export const icons = {
  'bounded-context': 'bounding-box',
  aggregate: 'package',
  'aggregate-root': 'hexagon',
  entity: 'identification-card',
  'value-object': 'diamonds-four',
  'domain-event': 'lightning',
  'domain-service': 'gear-six',
  repository: 'database',
  'read-model': 'books',
} satisfies Record<Role, TeamIcon>;
export const elements = Role.literals.map((role) => ({
  role,
  icon: icons[role],
  label:
    architectureNodePresets.find(
      (p) => p.architecture.family === 'ddd' && p.architecture.role === role,
    )?.label ?? role.replaceAll('-', ' '),
}));
export const Draft = UiSchema.TaggedEnum({
  Element: { name: Schema.String, role: Role, parent: Schema.String, subdomain: Subdomain },
  Link: { source: Schema.String, pattern: Schema.String, target: Schema.String },
});
export type Draft = typeof Draft.Type;
type ElementDraft = Extract<Draft, { _tag: 'Element' }>;
type LinkDraft = Extract<Draft, { _tag: 'Link' }>;
export const Panel = UiSchema.TaggedEnum({
  Closed: {},
  Editing: { draft: Draft, trigger: Schema.String },
  Saving: { draft: Draft, trigger: Schema.String, operationId: Schema.String },
});
export const link = () => Draft.Link({ source: '', target: '', pattern: '' });
export const isAggregate = (n: ZlozNode) =>
  n.kind === 'group' && n.architecture?.family === 'ddd' && n.architecture.role === 'aggregate';
export const canJoin = (role: Role) => role !== 'aggregate' && role !== 'bounded-context';

const card = { width: 190, height: 108 };
const frame = { width: 470, height: 332 };
function slot(graph: ZlozGraph, group: ZlozNode) {
  // Group children use world coordinates. Leave room for the frame title and sockets.
  const right = group.position.x + group.size.width - 22;
  const bottom = group.position.y + group.size.height - 20;
  // Fill down first to leave a clear path from the first member’s output.
  for (let x = group.position.x + 24; x + card.width <= right; x += card.width + 38) {
    for (let y = group.position.y + 56; y + card.height <= bottom; y += card.height + 28) {
      const position = { x, y };
      if (
        !graph.nodes.some(
          (n) =>
            n.id !== group.id && n.kind !== 'group' && overlaps({ position, size: card }, n, 12),
        )
      )
        return position;
    }
  }
  return undefined;
}
export function element(graph: ZlozGraph, draft: ElementDraft, id: string) {
  const label = draft.name.trim();
  if (!label || label.length > 120)
    return { type: 'blocked', reason: 'Enter a name of 1 to 120 characters.' } as const;
  const parent = graph.nodes.find((n) => n.id === draft.parent && isAggregate(n));
  if (draft.parent && (!parent || !canJoin(draft.role)))
    return {
      type: 'blocked',
      reason: 'Choose an available aggregate or place on the board.',
    } as const;
  const group = draft.role === 'aggregate';
  const size = group ? frame : card;
  const position = parent
    ? slot(graph, parent)
    : nextPosition(graph.nodes, size, group ? 100 : 200);
  if (!position)
    return {
      type: 'blocked',
      reason: 'No free space in this aggregate. Choose another or place on the board.',
    } as const;
  const node = createArchitectureNode({
    id,
    label,
    position,
    size,
    architecture:
      draft.role === 'bounded-context' && draft.subdomain
        ? { family: 'ddd', role: 'bounded-context', subdomain: draft.subdomain }
        : { family: 'ddd', role: draft.role },
    ...(group
      ? { kind: 'group' as const, ports: [] }
      : {
          ports: [
            { id: 'in', kind: 'input' as const, side: 'left' as const, offset: 0.5 },
            { id: 'out', kind: 'output' as const, side: 'right' as const, offset: 0.5 },
          ],
        }),
  });
  return {
    type: 'ready',
    node: parent ? { ...node, parentId: parent.id, extent: 'parent' as const } : node,
  } as const;
}

// Rebuild endpoint choices at submit time. Link only real ports, never infer
// a domain relationship from proximity, labels, or a plain canvas connection.
export function relationships(editor: EditorState, draft: LinkDraft) {
  const nodes = new Map(editor.graph.nodes.map((n) => [n.id, n]));
  const sources = resolveConnectionCreation({ ...editor, connection: null }).source.entries.filter(
    (c) => !c.reason && nodes.get(c.endpoint.node)?.architecture?.family === 'ddd',
  );
  const source = sources.find((c) => c.value === draft.source)?.endpoint;
  const from = source && nodes.get(source.node)?.architecture;
  const rules = dddRelationshipRules.filter(
    (rule) => from?.family === 'ddd' && rule.sources.includes(from.role),
  );
  const rule = rules.find((r) => dddRelationshipKey(r.architecture) === draft.pattern);
  const linked = new Set<string>();
  if (source && rule) {
    for (const edge of editor.graph.edges) {
      if (
        edge.architecture?.family !== 'ddd' ||
        dddRelationshipKey(edge.architecture) !== draft.pattern
      )
        continue;
      if (edge.source.node === source.node) linked.add(edge.target.node);
      if (rule.direction === 'symmetric' && edge.target.node === source.node)
        linked.add(edge.source.node);
    }
  }
  const candidates =
    source && rule
      ? resolveConnectionCreation({ ...editor, connection: source }).target.entries.filter((c) => {
          const to = nodes.get(c.endpoint.node)?.architecture;
          return (
            source.node !== c.endpoint.node &&
            to?.family === 'ddd' &&
            rule.targets.includes(to.role)
          );
        })
      : [];
  const targets = candidates.filter((c) => !c.reason && !linked.has(c.endpoint.node));
  const alreadyConnected =
    candidates.length > 0 && candidates.every((c) => linked.has(c.endpoint.node));
  const target = targets.find((c) => c.value === draft.target)?.endpoint;
  const decision =
    source &&
    target &&
    rule &&
    resolveDddRelationship(editor.graph, {
      sourceNodeId: source.node,
      targetNodeId: target.node,
      architecture: rule.architecture,
    });
  const edge =
    source && target && decision?.type === 'allowed'
      ? { source, target, label: decision.rule.label, architecture: decision.architecture }
      : undefined;
  return { sources, rules, targets, edge, alreadyConnected };
}

export const Action = UiSchema.TaggedEnum({
  OpenedElement: { role: Role, trigger: Schema.optional(Schema.String) },
  OpenedLink: {},
  TypedBeforeNameFocus: { character: Schema.String },
  ChangedDraft: { draft: Draft },
  Submitted: {},
  Closed: {},
  PressedEscape: {},
});
export type Action = typeof Action.Type;
