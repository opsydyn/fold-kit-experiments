import type { Model } from './model';

export function reviewSourceChanged(previous: Model, next: Model) {
  const before = previous.historyReview?.editor ?? previous.editor,
    after = next.historyReview?.editor ?? next.editor;
  return (
    previous.modelEpoch !== next.modelEpoch ||
    previous.modelIdentity !== next.modelIdentity ||
    previous.editions !== next.editions ||
    before.graph !== after.graph ||
    before.viewport !== after.viewport ||
    before.revision !== after.revision ||
    previous.historyReview?.editionId !== next.historyReview?.editionId
  );
}

export function c4EditorProtectionChanged(previous: Model, next: Model) {
  return (
    previous.editor.readOnly !== next.editor.readOnly ||
    previous.editor.historyLimit !== next.editor.historyLimit ||
    previous.editor.connection !== next.editor.connection ||
    previous.editor.fitViewTransition !== next.editor.fitViewTransition
  );
}
