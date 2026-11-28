import { Command, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Data, Effect, Layer, Schema } from 'effect';
import { expect, test, vi } from 'vitest';

import { makeClientRenderer } from '../src/client';
import { astroComponent } from '../src/component';
import { defineIslands } from '../src/runtime';
import { makeServerRenderer } from '../src/server';

const hydrating = { hydrate: 'load', displayName: 'Greeter', astroStaticSlot: true } as const;
const Message = UiSchema.TaggedEnum({
  ClickedGreet: {},
  ClickedBreak: {},
  SucceededGreet: { text: Schema.String },
});

class Broken extends Data.TaggedError('Broken')<{ readonly where: string }> {}

/** The service the greeter needs: what to say. */
class Greet extends Command.Service<Greet>()('test/Greet', {
  args: { name: Schema.String },
  success: Message,
}) {}

const Greeter = Html.component({
  name: 'Greeter',
  model: Schema.Struct({ text: Schema.String }),
  message: Message,
  props: Schema.Struct({ name: Schema.String }),
}).make({
  init: () => ({ text: 'Nothing yet' }),
  update: ($, message) => {
    if (message._tag === 'ClickedBreak') throw new Broken({ where: 'update' });
    if (message._tag === 'SucceededGreet') return { text: message.text };
    return $.set($.model).run(Greet.make({ name: $.props.name }));
  },
  view: (h, model) =>
    h.div.children(
      h.p(model.text),
      h.button.class('greet').on('click', Message.ClickedGreet()).children('Greet'),
      h.button.class('break').on('click', Message.ClickedBreak()).children('Break'),
    ),
});

const islands = defineIslands<Greet>();

/** A layer for `Greet` that counts how often it is built. */
// oxlint-disable-next-line linteffect/no-effect-wrapper-alias -- Each test needs its own count.
function greeting() {
  let built = 0;
  const count = Effect.sync(() => {
    built += 1;
    return ({ name }: { readonly name: string }) =>
      Effect.succeed(Message.SucceededGreet({ text: `Hello, ${name}` }));
  });
  return { layer: Greet.toLayer(count), built: () => built };
}

async function serverIsland(name: string, layer: ReturnType<typeof greeting>['layer']) {
  const { renderToStaticMarkup } = makeServerRenderer(islands.serverRuntime({ layer }));
  const { html } = await renderToStaticMarkup(Greeter, { name }, {}, hydrating);
  const island = document.createElement('astro-island');
  island.setAttribute('props', JSON.stringify({ name: [0, name] }));
  island.innerHTML = html;
  document.body.append(island);
  const text = () => island.querySelector('p')?.textContent;
  const press = (button: string) => island.querySelector<HTMLElement>(`.${button}`)?.click();
  return { island, text, press };
}

test('a component is accepted only where its services are provided', () => {
  expect(islands.astroComponent(Greeter)).toBe(Greeter);
  // @ts-expect-error -- no island runtime provides Greet.
  expect(astroComponent(Greeter)).toBe(Greeter);
  // @ts-expect-error -- a runtime's layer must provide every declared service.
  islands.clientRuntime({ layer: Layer.empty });
});

test('islands run in one runtime, whose layer is built once for the page', async () => {
  document.body.replaceChildren();
  const { layer, built } = greeting();
  const renderer = makeClientRenderer(islands.clientRuntime({ layer }));
  const ada = await serverIsland('Ada', layer);
  const grace = await serverIsland('Grace', layer);
  const builtOnServer = built();
  await renderer(ada.island)(Greeter, { name: 'Ada' }, {}, { client: 'load' });
  await renderer(grace.island)(Greeter, { name: 'Grace' }, {}, { client: 'load' });
  ada.press('greet');
  grace.press('greet');
  await vi.waitFor(() => expect(ada.text()).toBe('Hello, Ada'));
  await vi.waitFor(() => expect(grace.text()).toBe('Hello, Grace'));
  expect(built() - builtOnServer).toBe(1);
  ada.island.dispatchEvent(new Event('astro:unmount'));
  grace.island.dispatchEvent(new Event('astro:unmount'));
});

test('a configured fallback is shown in place of a failed island, and the hook runs', async () => {
  document.body.replaceChildren();
  const { layer } = greeting();
  const failures: Array<string> = [];
  const renderer = makeClientRenderer(
    islands.clientRuntime({
      layer,
      fallback: (_failure, h) => h.p.class('island-failed').children('This part could not load.'),
      onError: (failure) => Effect.sync(() => failures.push(failure.phase)),
    }),
  );
  const { island, press } = await serverIsland('Ada', layer);
  await renderer(island)(Greeter, { name: 'Ada' }, {}, { client: 'load' });
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  press('break');
  await vi.waitFor(() => expect(failures).toEqual(['run']));
  logged.mockRestore();
  expect(island.querySelector('.island-failed')?.textContent).toBe('This part could not load.');
  expect(island.querySelector('.greet')).toBeNull();
  expect(island.hasAttribute('data-effect-ui-failed')).toBe(true);
  island.dispatchEvent(new Event('astro:unmount'));
});
