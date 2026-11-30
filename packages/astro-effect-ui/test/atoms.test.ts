import { UiAtom, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Schema } from 'effect';
import { Atom, AtomRegistry } from 'effect/reactivity';
import { expect, test, vi } from 'vitest';

import { makeClientRenderer } from '../src/client';
import { defineIslands } from '../src/runtime';
import { makeServerRenderer } from '../src/server';

/**
 * Two islands on a page are two roots with nothing above them, so neither can own state
 * for the other. An Atom needs no owner: a reader takes it from the `AtomRegistry` in its
 * services, and every island on a page runs in the one runtime the renderer builds.
 */
const hydrating = { hydrate: 'load', displayName: 'Tally', astroStaticSlot: true } as const;
const countAtom = Atom.make(0).pipe(Atom.keepAlive);
const Count = UiAtom.share(countAtom, { name: 'Count', schema: Schema.Number });
const Message = UiSchema.TaggedEnum({ ClickedAdd: {} });
const Tally = Html.component({
  name: 'Tally',
  model: Schema.Null,
  message: Message,
  props: Schema.Struct({ label: Schema.String }),
  reads: { count: Count },
}).make({
  init: () => null,
  update: ($) => $.run(Count.set($.reads.count + 1)),
  view: (h) =>
    h.div.children(
      h.p(`${h.props.label}: ${h.reads.count}`),
      h.button.class('add').on('click', Message.ClickedAdd()).children('Add'),
    ),
});

const islands = defineIslands<AtomRegistry.AtomRegistry>();

async function serverIsland(label: string) {
  const { renderToStaticMarkup } = makeServerRenderer(
    islands.serverRuntime({ layer: AtomRegistry.layer }),
  );
  const { html } = await renderToStaticMarkup(Tally, { label }, {}, hydrating);
  const island = document.createElement('astro-island');
  island.setAttribute('props', JSON.stringify({ label: [0, label] }));
  island.innerHTML = html;
  document.body.append(island);
  return {
    island,
    html,
    text: () => island.querySelector('p')?.textContent,
    add: () => island.querySelector<HTMLElement>('.add')?.click(),
  };
}

test('two islands read and write one Atom through the page’s runtime', async () => {
  document.body.replaceChildren();
  const renderer = makeClientRenderer(islands.clientRuntime({ layer: AtomRegistry.layer }));
  const left = await serverIsland('Left');
  const right = await serverIsland('Right');
  expect(left.html).toContain('Left: 0');
  await renderer(left.island)(Tally, { label: 'Left' }, {}, { client: 'load' });
  await renderer(right.island)(Tally, { label: 'Right' }, {}, { client: 'load' });
  left.add();
  await vi.waitFor(() => expect(right.text()).toBe('Right: 1'));
  right.add();
  await vi.waitFor(() => expect(left.text()).toBe('Left: 2'));
  // An island that hydrates later joins at the current value, not the server's.
  const late = await serverIsland('Late');
  expect(late.text()).toBe('Late: 0');
  await renderer(late.island)(Tally, { label: 'Late' }, {}, { client: 'load' });
  await vi.waitFor(() => expect(late.text()).toBe('Late: 2'));
  for (const { island } of [left, right, late]) island.dispatchEvent(new Event('astro:unmount'));
});

test('with no registry on the server a reader is left for the browser to draw', async () => {
  // The types stop this: `defineIslands<AtomRegistry>` requires a layer on each side.
  // Reached anyway, the server logs the reader's failure and sends an empty root.
  const { renderToStaticMarkup } = makeServerRenderer({});
  const { html } = await renderToStaticMarkup(Tally, { label: 'Left' }, {}, hydrating);
  expect(html).not.toContain('Left: 0');
  expect(html).toContain('"~deferred":["/Tally"]');
});
