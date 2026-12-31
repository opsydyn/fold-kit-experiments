import { Data, Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { expect, test, vi } from 'vitest';

import renderer from '../src/client';
import server from '../src/server';

class Broken extends Data.TaggedError('Broken')<{ readonly where: string }> {}

const { renderToStaticMarkup } = server;
const hydrating = { hydrate: 'load', displayName: 'Card', astroStaticSlot: true } as const;
const Message = UiSchema.TaggedEnum({ ClickedToggle: {} });
const breaks = { init: false };

const Card = Html.component({
  name: 'Card',
  model: Schema.Struct({ open: Schema.Boolean, title: Schema.String }),
  message: Message,
  props: Schema.Struct({ title: Schema.String }),
  slots: ['default', 'footer'],
}).make({
  init: ({ props }) => {
    if (breaks.init) throw new Broken({ where: 'init' });
    return { open: true, title: props.title };
  },
  update: ($) => ({ ...$.model, open: !$.model.open }),
  view: (h, model) =>
    h.section.children(
      h.h2(model.title),
      h.button.on('click', Message.ClickedToggle()).children('Toggle'),
      model.open && h.div.class('body').children(h.slots.default),
      h.footer.children(h.slots.footer),
    ),
});

const slots = { default: '<p>Hello <b>Astro</b></p>', footer: '<small>Foot</small>' };
const props = { title: 'Welcome' };

/** An island as Astro delivers it, and the slots Astro reads back from its markup. */
async function serverIsland(given: Record<string, string> = slots) {
  const { html } = await renderToStaticMarkup(Card, props, given, hydrating);
  const island = document.createElement('astro-island');
  island.innerHTML = html;
  document.body.replaceChildren(island);
  const read = Object.fromEntries(
    [...island.querySelectorAll('astro-slot')].map((slot) => [
      slot.getAttribute('name') ?? 'default',
      slot.innerHTML,
    ]),
  );
  return { island, html, read };
}

test('a static component gets its slot content with nothing around it', async () => {
  const { html } = await renderToStaticMarkup(Card, props, slots, undefined);
  expect(html).toContain('<div class="body"><!--');
  expect(html).toContain('<p>Hello <b>Astro</b></p>');
  expect(html).toContain('<small>Foot</small>');
  expect(html).not.toContain('astro-slot');
});

test('an island keeps each slot in the element Astro reads it back from', async () => {
  const { html, read } = await serverIsland();
  // Astro looks for exactly these openings to know a slot was rendered.
  expect(html).toContain('<astro-slot><p>Hello <b>Astro</b></p></astro-slot>');
  expect(html).toContain('<astro-slot name="footer"><small>Foot</small></astro-slot>');
  expect(read).toEqual(slots);
});

test('slot content that is empty, or the client-only fallback, is not a slot to fill', async () => {
  const { html } = await renderToStaticMarkup(
    Card,
    props,
    { default: '  \n', fallback: '<p>Loading</p>' },
    hydrating,
  );
  expect(html).toContain('<h2>Welcome</h2>');
  expect(html).not.toContain('astro-slot');
  expect(html).not.toContain('Loading');
  await expect(renderToStaticMarkup(Card, props, { aside: '<p>x</p>' }, hydrating)).rejects.toThrow(
    'Card has no slot named "aside". It declares: default, footer.',
  );
});

test('a component whose slots get no content still renders and hydrates', async () => {
  const { html } = await renderToStaticMarkup(Card, props, {}, undefined);
  expect(html).toContain('<h2>Welcome</h2>');

  const { island } = await serverIsland({});
  const heading = island.querySelector('h2');
  expect(heading?.textContent).toBe('Welcome');
  expect(island.innerHTML).not.toContain('data-effect-ui-deferred');
  await renderer(island)(Card, props, {}, { client: 'load' });
  expect(island.querySelector('h2')).toBe(heading);
  island.querySelector('button')?.click();
  await vi.waitFor(() => expect(island.querySelector('.body')).toBeNull());
  island.dispatchEvent(new Event('astro:unmount'));

  const built = document.createElement('astro-island');
  document.body.replaceChildren(built);
  await renderer(built)(Card, props, {}, { client: 'only' });
  expect(built.querySelector('h2')?.textContent).toBe('Welcome');
  built.dispatchEvent(new Event('astro:unmount'));
});

test('hydration keeps the nodes the server rendered into a slot', async () => {
  const { island, read } = await serverIsland();
  const bold = island.querySelector('b');
  const small = island.querySelector('small');
  await renderer(island)(Card, props, read, { client: 'load' });
  expect(island.querySelector('b')).toBe(bold);
  expect(island.querySelector('small')).toBe(small);
  expect(island.querySelector('.body')?.innerHTML).toBe(
    '<astro-slot><p>Hello <b>Astro</b></p></astro-slot>',
  );

  // A slot taken out of the view and placed again gets a new element and the same nodes.
  island.querySelector('button')?.click();
  await vi.waitFor(() => expect(island.querySelector('.body')).toBeNull());
  expect(island.querySelector('small')).toBe(small);
  island.querySelector('button')?.click();
  await vi.waitFor(() => expect(island.querySelector('.body b')).toBe(bold));
  island.dispatchEvent(new Event('astro:unmount'));
});

test('a client-only island builds its slots from the HTML', async () => {
  const island = document.createElement('astro-island');
  document.body.replaceChildren(island);
  await renderer(island)(Card, props, slots, { client: 'only' });
  expect(island.querySelector('h2')?.textContent).toBe('Welcome');
  expect(island.querySelector('.body')?.innerHTML).toBe(
    '<astro-slot><p>Hello <b>Astro</b></p></astro-slot>',
  );
  expect(island.querySelector('footer')?.innerHTML).toBe(
    '<astro-slot name="footer"><small>Foot</small></astro-slot>',
  );
  island.dispatchEvent(new Event('astro:unmount'));
});

test('a slotted component that fails is restored with its slots, and stops a static build', async () => {
  const { island, read } = await serverIsland();
  const failures: Array<string> = [];
  island.addEventListener('effect-ui:error', (event) => {
    if (event instanceof CustomEvent) failures.push(event.detail.phase);
  });
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  breaks.init = true;
  await expect(renderer(island)(Card, props, read, { client: 'load' })).rejects.toThrow(
    'The Card island failed.',
  );
  expect(failures).toEqual(['activate']);
  expect(island.querySelector('.body b')?.textContent).toBe('Astro');
  expect(island.hasAttribute('data-effect-ui-failed')).toBe(true);

  const prerendering = { result: { createAstro: () => ({ isPrerendered: true }) } };
  const deferred = await renderToStaticMarkup(Card, props, slots, hydrating);
  expect(deferred.html).toContain('data-effect-ui-deferred');
  const built = renderToStaticMarkup.call(prerendering, Card, props, slots, undefined);
  await expect(built).rejects.toThrow(
    'Card rendered nothing on the server and has no client directive.',
  );
  breaks.init = false;
  logged.mockRestore();
});
