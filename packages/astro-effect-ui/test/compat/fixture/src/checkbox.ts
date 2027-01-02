import { astroComponent } from '@opsydyn/astro-effect-ui/component';
import { Schema } from 'effect';
import { Html } from 'effect/ui/html';

export default astroComponent(
  Html.component({
    name: 'Field',
    props: Schema.Struct({ label: Schema.String }),
    model: Schema.Null,
    message: Schema.Never,
  }).make({
    init: () => null,
    update: ({ model }) => model,
    view: (h) =>
      h.div.children(
        h.label.attr('for', h.id('input')).children(h.props.label),
        h.input.attr('type', 'checkbox').id(h.id('input')),
      ),
  }),
);
