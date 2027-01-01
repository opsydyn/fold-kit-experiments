import { astroComponent } from '@opsydyn/astro-effect-ui/component';
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';

const Message = UiSchema.TaggedEnum({ EditedName: { text: Schema.String } });

export default astroComponent(
  Html.component({ name: 'NameField', model: Schema.String, message: Message }).make({
    init: () => 'Initial',
    update: (_, message) => message.text,
    view: (h, name) =>
      h.div.children(
        h.input
          .attr('aria-label', 'Name')
          .value(name)
          .on('input', ({ value }) => Message.EditedName({ text: value })),
        h.span.children(name),
      ),
  }),
);
