import type { ZlozPlacementInput } from '@opsydyn/foldkit-zloz';
import { updateEditor, type EditorEvent } from '@opsydyn/foldkit-zloz';

import { workbenchPolicy } from './editor-policy';
import { Message } from './message';
import type { Model } from './model';
import { modelSessionBusy } from './model-sessions';
import { updateWorkbenchPlacement } from './palette';
import { controlHistoryPlayback, pauseHistoryPlayback } from './playback';
import { reviewSourceChanged, c4EditorProtectionChanged } from './review-source';
import { searchDiagram } from './search';
import { SaveThemePreference } from './theme-command';
import type { Return } from './transition';

// The full reducer uses these same transitions inside its review guards and reconciliation.
export function canvasHandlers(model: Model) {
  return {
    ObservedZlozInput: ({ message: input }) => {
      // SAFETY: The canvas and toolbar emit the package's typed EditorEvent contract.
      const event = input as EditorEvent;
      return {
        model: {
          ...model,
          editor: updateEditor(model.editor, event, workbenchPolicy(model)),
        },
      };
    },
    ObservedPlacementInput: ({ input }) => ({
      model: updateWorkbenchPlacement(
        model,
        /* SAFETY: the package placement host emits only typed placement input facts. */ input as ZlozPlacementInput,
      ),
    }),
    ClickedAdd: () => {
      let sequence = model.sequence + 1;
      while (model.editor.graph.nodes.some((node) => node.id === `step-${sequence}`)) sequence++;
      const editor = updateEditor(model.editor, {
        type: 'NodeAdded',
        node: {
          id: `step-${sequence}`,
          label: `Step ${sequence}`,
          position: { x: 70, y: 230 },
          size: { width: 180, height: 90 },
          ports: [
            { id: 'in', kind: 'input', side: 'left', offset: 0.5 },
            { id: 'out', kind: 'output', side: 'right', offset: 0.5 },
          ],
        },
      });
      return { model: { ...model, editor, sequence } };
    },
    ChangedPlaybackReducedMotion: ({ reducedMotion }) => ({
      model: controlHistoryPlayback(
        { ...model, playbackReducedMotion: reducedMotion },
        { type: 'ReducedMotionChanged', reducedMotion },
      ),
    }),
    ChangedPlaybackVisibility: ({ visible }) => ({
      model: visible
        ? { ...model, playbackVisible: true }
        : pauseHistoryPlayback({ ...model, playbackVisible: false }),
    }),
    LoadedThemePreference: ({ themePreference }) => ({
      model: model.themePreference === null ? { ...model, themePreference } : model,
    }),
    ChangedSystemColorScheme: ({ colorScheme }) => ({
      model: { ...model, systemColorScheme: colorScheme },
    }),
    SelectedThemePreference: ({ themePreference }) => ({
      model: { ...model, themePreference },
      commands: [SaveThemePreference.make({ themePreference })],
    }),
    CompletedColorSchemeSave: () => ({ model }),
    FailedColorSchemeSave: () => ({
      model: { ...model, notice: 'Theme changed for this visit. Your browser could not save it.' },
    }),
    ChangedDiagramSearch: ({ query }) => ({ model: { ...model, searchQuery: query } }),
    SelectedSearchScope: ({ scope }) => ({ model: { ...model, searchScope: scope } }),
    SubmittedDiagramSearch: ({ query, scope, modelId, epoch }) => {
      if (model.modelIdentity.id !== modelId || model.modelEpoch !== epoch) return { model };
      const result = searchDiagram(model.editor, query, scope)[0];
      if (!result) return { model };
      return { model: { ...model, editor: updateEditor(model.editor, result.event) } };
    },
    PressedSidebarEscape: () => ({
      model: model.sidebarCollapsed ? model : { ...model, sidebarCollapsed: true },
    }),
    ClickedWorkbenchSidebar: () => ({
      model: { ...model, sidebarCollapsed: !model.sidebarCollapsed },
    }),
  } satisfies {
    [Tag in Message['_tag']]?: (message: Extract<Message, { _tag: Tag }>) => Return<Model, Message>;
  };
}

function transition(model: Model, message: Message): Return<Model, Message> | null {
  const handlers = canvasHandlers(model);
  if (message._tag === 'ObservedModelInput') {
    if (message.modelId !== model.modelIdentity.id || message.epoch !== model.modelEpoch)
      return { model };
    return handlers.ObservedZlozInput(Message.ObservedZlozInput({ message: message.message }));
  }
  return Message.matchOrElse(message, handlers, () => null);
}

// Before any specialist action there are no drafts or consents to clear.
// Advance their generations on the same source and permission changes.
export function updateCanvas(model: Model, message: Message): Return<Model, Message> | null {
  const result = transition(model, message);
  if (!result || result.model === model) return result;
  const next = result.model;
  const changed =
    reviewSourceChanged(model, next) || modelSessionBusy(model) !== modelSessionBusy(next);
  if (!changed && !c4EditorProtectionChanged(model, next)) return result;
  return {
    ...result,
    model: {
      ...next,
      mappingConsentRun: changed ? model.mappingConsentRun + 1 : model.mappingConsentRun,
      c4PlanRun: model.c4PlanRun + 1,
    },
  };
}
