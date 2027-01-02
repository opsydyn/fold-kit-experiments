import { Effect, Layer, Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { expect, onTestFinished, test, vi } from 'vitest';

import { makeClientRenderer } from '../src/client';
import server from '../src/server';

const Message = UiSchema.TaggedEnum({ ClickedAdd: {} });
const starts = vi.fn();
function counter(slots: readonly ['default'] | readonly []) {
  return Html.component({
    name: 'PersistentCounter',
    props: Schema.Struct({ label: Schema.String }),
    model: Schema.Int,
    message: Message,
    slots,
  }).make({
    init: ({ props }) => {
      starts(props.label);
      return 0;
    },
    update: ({ model }) => model + 1,
    view: (h, n) =>
      h.div.children(
        h.button.on('click', Message.ClickedAdd()).children(h.props.label + ' ' + n),
        h.slots?.default,
      ),
  });
}

const fixture = () => {
  const island = document.createElement('astro-island');
  document.body.append(island);
  const remove = () => island.dispatchEvent(new Event('astro:unmount'));
  onTestFinished(() => {
    remove();
    island.remove();
  });
  return { island, remove };
};

test.each([true, false])(
  'a kept counter updates its props without losing focus or edits, slotted %s',
  async (slotted) => {
    const { island } = fixture();
    const component = counter(slotted ? ['default'] : []);
    const slots: Record<string, string> = slotted ? { default: '<strong>Slot</strong>' } : {};
    const { renderToStaticMarkup } = server;
    const { html } = await renderToStaticMarkup(component, { label: 'A' }, slots, {
      hydrate: 'load',
      displayName: 'Counter',
      astroStaticSlot: true,
    });
    island.innerHTML = html;
    const slot = island.querySelector('strong');
    const mount = makeClientRenderer()(island);
    await mount(component, { label: 'A' }, slots, { client: 'load' });
    const button = island.querySelector('button');
    button?.focus();
    button?.click();
    await vi.waitFor(() => expect(button?.textContent).toBe('A 1'));
    island.setAttribute('props', 'B');
    await mount(component, { label: 'B' }, slots, { client: 'load' });
    await vi.waitFor(() => expect(island.querySelector('button')?.textContent).toBe('B 1'));
    expect(document.activeElement).toBe(button);
    expect(island.querySelector('strong')).toBe(slot);
  },
);

test.each([true, false])(
  'skip superseded starts behind a pending Layer, removed %s',
  async (removed) => {
    const { island, remove } = fixture();
    const component = counter([]);
    starts.mockClear();
    const layer = Layer.effectDiscard(Effect.sleep(40));
    const mount = makeClientRenderer({ layer })(island);
    const ready = ['A', 'B', 'C'].map((label) => {
      island.setAttribute('props', label);
      return mount(component, { label }, {}, { client: 'only' });
    });
    if (removed) remove();
    await Promise.all(ready);
    await Effect.sleep(60).pipe(Effect.runPromise);
    expect(starts.mock.calls).toEqual(removed ? [] : [['C']]);
    expect(island.textContent).toBe(removed ? '' : 'C 0');
  },
);
