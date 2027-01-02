import { expect, test } from 'vitest';

import { updateCanvas } from '../src/editor/canvas-update';
import { Message } from '../src/editor/message';
import { init, type Model } from '../src/editor/model';
import { update } from '../src/editor/update';

test('first canvas edits agree with the complete reducer and reject stale input', () => {
  let model: Model = init().model;
  const input = (epoch: number) =>
    Message.ObservedModelInput({
      modelId: model.modelIdentity.id,
      epoch,
      message: { type: 'UndoPressed' },
    });
  for (const message of [
    Message.LoadedThemePreference({ themePreference: 'system' }),
    Message.ChangedSystemColorScheme({ colorScheme: 'dark' }),
    Message.ChangedPlaybackReducedMotion({ reducedMotion: true }),
    Message.ChangedPlaybackVisibility({ visible: false }),
    Message.ClickedWorkbenchSidebar(),
    Message.ClickedAdd(),
    input(model.modelEpoch + 1),
    input(model.modelEpoch),
  ]) {
    const next = update(model, message);
    expect(updateCanvas(model, message)).toEqual(next);
    model = next.model;
  }
  expect(model.editor.graph).toEqual(init().model.editor.graph);
  expect(updateCanvas(model, Message.SelectedWorkbenchSection({ section: 'history' }))).toBeNull();
});
