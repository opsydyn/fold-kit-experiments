import { astroComponent } from '@opsydyn/astro-effect-ui/component';
import { Data, Schema } from 'effect';
import { Html } from 'effect/ui/html';

class Unavailable extends Data.TaggedError('Unavailable') {}

// Leave no server-rendered control that could trigger client:interaction.
const init = () => {
  if (import.meta.env.SSR) throw new Unavailable();
  return 'Root restored';
};

export const Deferred = astroComponent(
  Html.component({ name: 'Deferred', model: Schema.String, message: Schema.Never }).make({
    init,
    update: ({ model }) => model,
    view: (h, label) => h.p(label),
  }),
);

export const DeferredCard = astroComponent(
  Html.component({
    name: 'DeferredCard',
    model: Schema.String,
    message: Schema.Never,
    slots: ['default'],
  }).make({
    init,
    update: ({ model }) => model,
    view: (h) => h.section.children(h.slots.default),
  }),
);
