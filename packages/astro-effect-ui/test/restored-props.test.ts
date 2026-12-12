import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { expect, onTestFinished, test } from 'vitest';

import renderer from '../src/client';
import server from '../src/server';

const Message = UiSchema.TaggedEnum({ ChangedDocument: { id: Schema.String } });
const Inspector = Html.component({
  name: 'Inspector',
  props: Schema.Struct({ id: Schema.String }),
  model: Schema.String,
  message: Message,
}).make({
  init: ({ props }) => props.id,
  onPropsChange: (props) => Message.ChangedDocument({ id: props.id }),
  update: (_, message) => message.id,
  view: (h, model) => h.p(model),
});

// Characterize 4.2.1. When qualifying Effect-TS/effect#11826, expect B in the second case.
test.each(['A', 'B'])('restoring inspector A under document %s on Effect 4.2.1', async (id) => {
  const { renderToStaticMarkup } = server;
  const { html } = await renderToStaticMarkup(
    Inspector,
    { id: 'A' },
    {},
    {
      hydrate: 'load',
      displayName: 'Inspector',
      astroStaticSlot: true,
    },
  );
  const island = document.createElement('astro-island');
  island.innerHTML = html;
  const paragraph = island.querySelector('p');
  expect(paragraph?.textContent).toBe('A');
  onTestFinished(() => {
    island.dispatchEvent(new Event('astro:unmount'));
  });
  await renderer(island)(Inspector, { id }, {}, { client: 'load' });
  expect(island.querySelector('p')).toBe(paragraph);
  expect(paragraph?.textContent).toBe('A');
});
