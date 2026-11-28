import { Html } from '@effect/ui/html';
import { Schema } from 'effect';

export const Card = Html.component({
  name: 'PackedAstroCard',
  props: Schema.Struct({ title: Schema.String }),
  model: Schema.String,
  message: Schema.Never,
  slots: ['default', 'footer'],
}).make({
  init: ({ props }) => props.title,
  update: ({ model }) => model,
  view: (h, title) =>
    h.section.children(h.h2(title), h.slots.default, h.footer.children(h.slots.footer)),
});
