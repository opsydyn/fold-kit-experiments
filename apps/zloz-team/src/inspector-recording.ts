import type { Message } from './editor/main';

/**
 * Message tags the inspector does not record on a developer's machine.
 *
 * Every pointer move over a board's canvas is one `ObservedEditorInput`, and the
 * inspector keeps a session's last 1,000 entries, so a few seconds of dragging pushes out
 * whatever came before it. Leaving the tag out keeps the edits either side of a drag in
 * view. Later entries still show what the input changed in the Model.
 */
export const notRecorded = ['ObservedEditorInput'] as const satisfies ReadonlyArray<
  Message['_tag']
>;
