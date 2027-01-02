import { Effect, Queue, Schema, Stream } from 'effect';
import { Command, Subscription, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { updateCanvas } from './canvas-update';
import { Message as WorkbenchMessage } from './message';
import { init as initModel, type Model as WorkbenchModel } from './model';
import { renderWorkbench } from './render-workbench';
import { LoadThemePreference } from './theme-command';

type Tools = typeof import('./tools');
const ToolState = UiSchema.TaggedEnum({
  Idle: {},
  Unavailable: {},
  Loading: { intent: WorkbenchMessage, revision: Schema.Number },
  Available: { tools: Schema.Unknown },
});

const Model = UiSchema.TaggedEnum({
  Preparing: {},
  Ready: { workbench: Schema.Unknown, toolState: ToolState },
  Failed: {},
});
export const Lifecycle = UiSchema.TaggedEnum({
  SucceededIdentity: { namespace: Schema.String, compact: Schema.Boolean },
  FailedIdentity: {},
  SucceededTools: { tools: Schema.Unknown },
  FailedTools: {},
  ClickedRetryIdentity: {},
});
const Message = Schema.Union([Lifecycle, WorkbenchMessage]);
type Message = typeof Message.Type;

export const loadTools = Command.make('LoadWorkbenchTools', { args: {} }, () =>
  Effect.tryPromise(() => import('./tools')).pipe(
    Effect.match({
      onSuccess: (tools) => Lifecycle.SucceededTools({ tools }),
      onFailure: () => Lifecycle.FailedTools(),
    }),
  ),
);

export const allocateIdentity = Command.make('AllocateIdentity', { args: {} }, () =>
  Effect.try(() => ({
    namespace: globalThis.crypto.randomUUID(),
    // Read once at startup. Rotating the device must not override the user's choice.
    compact: globalThis.matchMedia?.('(max-width: 760px)').matches ?? false,
  })).pipe(
    Effect.match({
      onSuccess: (initial) => Lifecycle.SucceededIdentity(initial),
      onFailure: () => Lifecycle.FailedIdentity(),
    }),
  ),
);

function mediaPreference(
  name: string,
  query: string,
  message: (value: boolean) => WorkbenchMessage,
) {
  return Subscription.make(
    name,
    Stream.callback<WorkbenchMessage>((queue) => {
      const watch = Effect.sync(() => {
        const media = window.matchMedia(query);
        const listener = () => Queue.offerUnsafe(queue, message(media.matches));
        media.addEventListener('change', listener);
        listener();
        return () => media.removeEventListener('change', listener);
      });
      return Effect.acquireRelease(watch, Effect.sync);
    }),
  );
}

const reducedMotion = mediaPreference(
  'reduced-motion',
  '(prefers-reduced-motion: reduce)',
  (reducedMotion) => WorkbenchMessage.ChangedPlaybackReducedMotion({ reducedMotion }),
);
const colorScheme = mediaPreference('color-scheme', '(prefers-color-scheme: dark)', (dark) =>
  WorkbenchMessage.ChangedSystemColorScheme({ colorScheme: dark ? 'dark' : 'light' }),
);
const visibility = Subscription.make(
  'visibility',
  Stream.suspend(() => {
    const snapshot = () =>
      WorkbenchMessage.ChangedPlaybackVisibility({
        visible: document.visibilityState === 'visible',
      });
    return Stream.concat(
      Stream.fromEffect(Effect.sync(snapshot)),
      Stream.map(Stream.fromEventListener(document, 'visibilitychange'), snapshot),
    );
  }),
);

function readWorkbench(model: typeof Model.Type): WorkbenchModel | null {
  // SAFETY: only a successful identity allocation creates a Ready workbench.
  return model._tag === 'Ready' ? (model.workbench as WorkbenchModel) : null;
}

export default Html.component({ name: 'ZlozArchitecture', model: Model, message: Message }).make({
  init: ($) => $.set(Model.Preparing()).run(allocateIdentity.make({})),
  update: ($, message) => {
    const model = $.model;
    if (message._tag === 'SucceededIdentity') {
      if (model._tag !== 'Preparing') return $.set(model);
      return $.set(
        Model.Ready({
          toolState: ToolState.Idle(),
          workbench: { ...initModel(message.namespace).model, sidebarCollapsed: message.compact },
        }),
      ).run(LoadThemePreference.make({}));
    }
    if (message._tag === 'FailedIdentity') {
      return $.set(model._tag === 'Preparing' ? Model.Failed() : model);
    }
    if (message._tag === 'ClickedRetryIdentity') {
      if (model._tag !== 'Failed') return $.set(model);
      return $.set(Model.Preparing()).run(allocateIdentity.make({}));
    }
    const current = readWorkbench(model);
    if (!current || model._tag !== 'Ready') return $.set(model);
    let state = model.toolState;
    if (message._tag === 'FailedTools') {
      if (state._tag !== 'Loading') return $.set(model);
      return $.set(Model.Ready({ toolState: ToolState.Unavailable(), workbench: current }));
    }
    if (message._tag === 'SucceededTools') {
      if (state._tag !== 'Loading') return $.set(model);
      const pending = state;
      state = ToolState.Available({ tools: message.tools });
      // Closing the controls while a section downloads cancels its navigation.
      if (current.sidebarCollapsed && pending.intent._tag === 'SelectedWorkbenchSection')
        return $.set(Model.Ready({ toolState: state, workbench: current }));
      if (current.editor.revision !== pending.revision || current.editor.gesture.type !== 'idle')
        return $.set(
          Model.Ready({
            toolState: state,
            workbench: {
              ...current,
              notice: 'Diagram changed while loading tools. Please repeat the action.',
            },
          }),
        );
      message = pending.intent;
    }
    // SAFETY: the scoped command supplies the tools module only after a successful import.
    const next =
      state._tag === 'Available'
        ? (state.tools as Tools).update(current, message)
        : updateCanvas(current, message);
    if (!next) {
      if (state._tag === 'Loading') {
        if (
          state.intent._tag === 'SelectedWorkbenchSection' &&
          message._tag === 'SelectedWorkbenchSection'
        )
          return $.set(
            Model.Ready({
              workbench: current,
              toolState: ToolState.Loading({ intent: message, revision: current.editor.revision }),
            }),
          );
        return $.set(model);
      }
      return $.set(
        Model.Ready({
          toolState: ToolState.Loading({ intent: message, revision: current.editor.revision }),
          workbench: current,
        }),
      ).run(loadTools.make({}));
    }
    return $.set(
      next.model === current && state === model.toolState
        ? model
        : Model.Ready({ workbench: next.model, toolState: state }),
    ).run(...(next.interrupts ?? []), ...(next.commands ?? []));
  },
  subscriptions: ($) => {
    const workbench = readWorkbench($.model);
    if (!workbench) return [];
    const playback = workbench.historyPlayback?.cursor;
    const timer =
      playback?.status !== 'playing'
        ? []
        : [
            Subscription.make(
              'playback',
              [workbench.modelIdentity.id, workbench.playbackRun, playback.intervalMs],
              ([modelId, run, intervalMs]) =>
                Stream.tick(intervalMs).pipe(
                  Stream.drop(1),
                  Stream.map(() =>
                    WorkbenchMessage.AdvancedEditionPlayback({
                      modelId,
                      run,
                      milliseconds: intervalMs,
                    }),
                  ),
                ),
            ),
          ];
    return [reducedMotion, colorScheme, visibility, ...timer];
  },
  view: (h, model) =>
    Model.match(model, {
      Preparing: () => h.p.attr('role', 'status').children('Preparing workbench…'),
      Failed: () =>
        h.div.children(
          h.p
            .attr('role', 'alert')
            .children('Could not allocate a model identity. Your files remain unchanged.'),
          h.button
            .attr('type', 'button')
            .on('click', Lifecycle.ClickedRetryIdentity())
            .children('Try again'),
        ),
      Ready: ({ workbench, toolState }) => {
        // SAFETY: only the initializer and typed workbench reducer construct Ready.
        const current = workbench as WorkbenchModel;
        const displayed = ToolState.match(toolState, {
          Idle: () => current,
          Available: () => current,
          Loading: () => ({ ...current, notice: 'Loading tools…' }),
          Unavailable: () => ({
            ...current,
            notice:
              'Tools unavailable. Check your connection and try the action again. Your diagram is preserved.',
          }),
        });
        // SAFETY: only loadTools can supply the available module.
        return renderWorkbench(
          displayed,
          h,
          (message): Message => message,
          toolState._tag === 'Available' ? (toolState.tools as Tools) : null,
        );
      },
    }),
});
