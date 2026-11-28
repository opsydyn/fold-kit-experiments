import { Command, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Effect, Schema } from 'effect';

const Message = UiSchema.TaggedEnum({
  ClickedGreet: {},
  SucceededGreet: { text: Schema.String },
});

/** A service an island needs: the runtime modules provide it. */
export class Greet extends Command.Service<Greet>()('compat/Greet', {
  args: { name: Schema.String },
  success: Message,
}) {}

const greet = Effect.succeed(({ name }: { readonly name: string }) =>
  Effect.succeed(Message.SucceededGreet({ text: `Hello, ${name}` })),
);

export const greetLayer = Greet.toLayer(greet);

export const Greeter = Html.component({
  name: 'PackedAstroGreeter',
  props: Schema.Struct({ name: Schema.String }),
  model: Schema.Struct({ text: Schema.String }),
  message: Message,
}).make({
  init: () => ({ text: 'Greeting pending' }),
  update: ($, message) =>
    message._tag === 'SucceededGreet'
      ? { text: message.text }
      : $.set($.model).run(Greet.make({ name: $.props.name })),
  view: (h, model) => h.button.on('click', Message.ClickedGreet()).children(model.text),
});
