import { previewEventStormingDddMapping, type ZlozGraph } from '@opsydyn/foldkit-zloz';
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';

import { WorkshopRole } from './workshop';

export const Stage = Schema.Literals(['Big Picture', 'Process Modelling', 'Software Design']);
export type Stage = typeof Stage.Type;
const fields = { role: WorkshopRole, text: Schema.String, saved: Schema.Number };
export const Capture = UiSchema.TaggedEnum({
  Closed: {},
  Editing: { ...fields, notice: Schema.String },
  Saving: {
    ...fields,
    continuation: Schema.Literals(['continue', 'stop']),
    operationId: Schema.String,
    lines: Schema.Array(Schema.String),
  },
});
export type Capture = typeof Capture.Type;

export function captureLines(text: string) {
  return text
    .split(/\r\n?|\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}
export function captureProblem(text: string) {
  const lines = captureLines(text);
  if (lines.length > 50) return 'Split this list into groups of up to 50 notes.';
  const long = lines.findIndex((line) => line.length > 120);
  if (long >= 0) return 'Shorten note ' + (long + 1) + ' to 120 characters or fewer.';
  return '';
}

export function restoreDraft(
  capture: Extract<Capture, { _tag: 'Saving' }>,
  lines: readonly string[],
  notice: string,
) {
  return Capture.Editing({
    role: capture.role,
    saved: capture.saved,
    text: [...lines, capture.text].filter(Boolean).join('\n'),
    notice,
  });
}

// Only the advisory projection is used. Candidates do not authorize retyping the source.
export function designHint(graph: ZlozGraph, id: string) {
  const result = previewEventStormingDddMapping(graph).nodes.find((n) => n.nodeId === id);
  if (!result) return 'Select a workshop note to explore its DDD interpretation.';
  if (result.type === 'proposed')
    return 'Candidate · ' + result.architecture.role.replaceAll('-', ' ') + '. ' + result.reason;
  if (result.type === 'ambiguous')
    return (
      'Discuss ' +
      result.candidates.map((a) => a.role.replaceAll('-', ' ')).join(' or ') +
      '. ' +
      result.reason
    );
  return result.reason;
}
