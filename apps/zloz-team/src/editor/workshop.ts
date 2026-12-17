import {
  architectureNodePresets,
  createArchitectureNode,
  resolveEventStormingNodeSemantics,
  type ZlozGraphOperation,
  type ZlozNode,
  type ZlozOperationDocument,
} from '@opsydyn/foldkit-zloz';
import { Option, Schema } from 'effect';

import { prefersReducedMotion } from '../appearance/preferences';
import { nextPosition, overlaps } from './placement';

export const WorkshopRole = Schema.Literals([
  'domain-event',
  'hotspot',
  'command',
  'policy',
  'actor',
  'external-system',
]);
export const WorkshopStatus = Schema.Literals(['open', 'resolved']);
export const workshopNotes = [
  { role: 'domain-event', label: 'Add event' },
  { role: 'hotspot', label: 'Add hotspot' },
  { role: 'command', label: 'Add command' },
  { role: 'policy', label: 'Add policy' },
  { role: 'actor', label: 'Add actor' },
  { role: 'external-system', label: 'Add external system' },
] as const;

const size = { width: 190, height: 118 };

export const Direction = Schema.Literals(['earlier', 'later']);
export function swapNotes(
  document: ZlozOperationDocument,
  id: string,
  direction: typeof Direction.Type,
): Option.Option<ZlozGraphOperation> {
  const all = document.graph.nodes;
  const note = all.find((node) => node.id === id);
  if (!note || note.kind === 'group' || !resolveEventStormingNodeSemantics(note))
    return Option.none();
  const siblings = all
    .filter(
      (n) =>
        n.parentId === note.parentId && n.kind !== 'group' && resolveEventStormingNodeSemantics(n),
    )
    .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);
  const other = siblings[siblings.indexOf(note) + (direction === 'earlier' ? -1 : 1)];
  if (!other) return Option.none();
  const moved = [
    { ...note, position: other.position },
    { ...other, position: note.position },
  ];
  if (
    overlaps(moved[0]!, moved[1]!) ||
    moved.some((n) =>
      all.some((b) => b !== note && b !== other && b.parentId === n.parentId && overlaps(n, b)),
    )
  )
    return Option.none();
  return Option.some<ZlozGraphOperation>({
    type: 'MoveNodes',
    nodes: moved.map((n) => ({
      id: n.id,
      expected: document.nodes.find((clock) => clock.id === n.id)!.geometry,
      position: n.position,
    })),
  });
}

export function createWorkshopNote(
  role: typeof WorkshopRole.Type,
  id: string,
  existing: readonly ZlozNode[],
  title?: string,
) {
  const position = nextPosition(existing, size);
  const label = architectureNodePresets.find(
    ({ architecture }) => architecture.family === 'event-storming' && architecture.role === role,
  )?.label;
  return createArchitectureNode({
    id,
    label: title ?? (role === 'hotspot' ? 'What needs discussion?' : (label ?? 'Workshop note')),
    architecture:
      role === 'hotspot'
        ? { family: 'event-storming', role, status: 'open' }
        : { family: 'event-storming', role },
    position,
    size,
    ports:
      role === 'hotspot'
        ? []
        : [
            { id: 'in', kind: 'input', side: 'left', offset: 0.5 },
            { id: 'out', kind: 'output', side: 'right', offset: 0.5 },
          ],
  });
}

export function hotspotStatus(node: ZlozNode | undefined) {
  const meaning = node && resolveEventStormingNodeSemantics(node);
  return meaning?.kind === 'annotation' ? meaning.status : null;
}

export function changedHotspots(before: ZlozOperationDocument, after: ZlozOperationDocument) {
  if (before.graph.nodes === after.graph.nodes || before.version >= after.version) return [];
  const known = new Map(before.nodes.map((clock) => [clock.id, clock]));
  const nodes = new Map(before.graph.nodes.map((node) => [node.id, node]));
  return after.graph.nodes.flatMap((node) => {
    const status = hotspotStatus(node);
    const clock = known.get(node.id);
    // A tombstone represents a previously seen note restored by Undo.
    return status && (!clock || (clock.present && hotspotStatus(nodes.get(node.id)) !== status))
      ? [{ id: node.id, status }]
      : [];
  });
}

export function revealHotspots(
  run: number,
  changes: readonly { id: string; status: typeof WorkshopStatus.Type }[],
) {
  if (prefersReducedMotion()) return;
  const board = document.querySelector(
    `[data-edge-motion-run="${run}"][data-canvas-emphasis="event-storming"]`,
  );
  if (!board) return;
  for (const { id, status } of changes) {
    const ring = board.querySelector(
      `[data-hotspot-flare="${CSS.escape(id)}"][data-hotspot-state="${status}"]`,
    );
    if (!ring) continue;
    for (const animation of ring.getAnimations()) animation.cancel();
    ring.animate(
      status === 'open'
        ? [
            { opacity: 0.85, transform: 'scale(0.94)' },
            { opacity: 0, transform: 'scale(1.4)' },
          ]
        : [
            { opacity: 0.7, transform: 'scale(1.3)' },
            { opacity: 0, transform: 'scale(1)' },
          ],
      { duration: 360, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    );
  }
}
