import { astroComponent } from '@opsydyn/astro-effect-ui/component';
import { Effect, Schema } from 'effect';
import { Command, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { teamIcon } from '../appearance/icons';

// Only the public field identifier and label enter the island. Secrets stay
// in the server-rendered read-only control, outside the UI model and messages.
const Props = Schema.Struct({ field: Schema.String, label: Schema.String });
const Model = Schema.Struct({
  ...Props.fields,
  state: Schema.Literals(['idle', 'copying', 'copied', 'manual', 'unavailable']),
});
const Message = UiSchema.TaggedEnum({
  ClickedCopy: {},
  SucceededCopy: {},
  FailedCopy: { selected: Schema.Boolean },
});
const CopyField = Command.make('CopyTeamField', { args: { field: Schema.String } }, ({ field }) =>
  Effect.gen(function* () {
    const input = document.getElementById(field);
    if (
      !(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) ||
      !input.readOnly
    )
      return Message.FailedCopy({ selected: false });
    const copied = yield* Effect.tryPromise(async () =>
      navigator.clipboard.writeText(input.value),
    ).pipe(Effect.isSuccess);
    if (copied) return Message.SucceededCopy();
    input.focus();
    input.select();
    return Message.FailedCopy({ selected: true });
  }),
);
export default astroComponent(
  Html.component({ name: 'TeamsCopyField', model: Model, message: Message, props: Props }).make({
    init: ({ props }) => ({ ...props, state: 'idle' as const }),
    update: ($, message) =>
      Message.match(message, {
        ClickedCopy: () =>
          $.set({ ...$.model, state: 'copying' }).run(CopyField.make({ field: $.model.field })),
        SucceededCopy: () => $.set({ ...$.model, state: 'copied' }),
        FailedCopy: ({ selected }) =>
          $.set({ ...$.model, state: selected ? 'manual' : 'unavailable' }),
      }),
    view: (h, model) =>
      h.div.class('admin-copy').children(
        h.button
          .attr('type', 'button')
          .attr('aria-label', model.label)
          .disabled(model.state === 'copying')
          .on('click', Message.ClickedCopy())
          .children(teamIcon(h, 'clipboard', 17), 'Copy'),
        h.span.attr('aria-live', 'polite').children(
          {
            idle: '',
            copying: 'Copying…',
            copied: 'Copied',
            manual: 'Text selected. Copy it manually.',
            unavailable: 'Select the text and copy it manually.',
          }[model.state],
        ),
      ),
  }),
);
