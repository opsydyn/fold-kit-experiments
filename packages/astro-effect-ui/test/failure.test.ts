import { Data, Logger, Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { expect, onTestFinished, test, vi } from 'vitest';

import renderer, { makeClientRenderer } from '../src/client';
import server, { makeServerRenderer } from '../src/server';

class Broken extends Data.TaggedError('Broken')<{ readonly where: string }> {}

const hydrating = { hydrate: 'load', displayName: 'Counter', astroStaticSlot: true } as const;
const Message = UiSchema.TaggedEnum({ ClickedAdd: {}, ClickedBreak: {} });

/** Where the counter is told to fail, for one test at a time. */
const breaks = { init: false, detail: false };

const Counter = Html.component({
  name: 'Counter',
  model: Schema.Struct({ count: Schema.Number }),
  message: Message,
  props: Schema.Struct({ start: Schema.Number }),
}).make({
  init: ({ props }) => {
    if (breaks.init) throw new Broken({ where: 'init' });
    return { count: props.start };
  },
  update: ($, message) => {
    if (message._tag === 'ClickedBreak') throw new Broken({ where: 'update' });
    return { count: $.model.count + 1 };
  },
  view: (h, model) =>
    h.div.children(
      h.p(`Count: ${model.count}`),
      h.button.class('add').on('click', Message.ClickedAdd()).children('Add'),
      h.button.class('break').on('click', Message.ClickedBreak()).children('Break'),
    ),
});

type Failure = Readonly<{ error: unknown; phase: string }>;

/** An island holding the server's render of the counter, and the failures it reports. */
async function serverIsland(start: number) {
  const { html } = await renderToStaticMarkup(Counter, { start }, {}, hydrating);
  const island = document.createElement('astro-island');
  island.setAttribute('props', JSON.stringify({ start: [0, start] }));
  island.innerHTML = html;
  document.body.replaceChildren(island);
  const failures: Array<Failure> = [];
  document.body.addEventListener(
    'effect-ui:error',
    (event) => {
      if (event instanceof CustomEvent) failures.push(event.detail);
    },
    { once: true },
  );
  const text = () => island.querySelector('p')?.textContent;
  return { island, failures, text };
}

const { renderToStaticMarkup } = server;

const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => undefined);

test('a component that fails while hydrating keeps the server markup and is reported', async () => {
  const { island, failures, text } = await serverIsland(3);
  breaks.init = true;
  const logged = quiet();
  await expect(renderer(island)(Counter, { start: 3 }, {}, { client: 'load' })).rejects.toThrow(
    'The Counter island failed.',
  );
  breaks.init = false;
  logged.mockRestore();
  expect(text()).toBe('Count: 3');
  expect(island.hasAttribute('data-effect-ui-failed')).toBe(true);
  expect(failures.map((failure) => failure.phase)).toEqual(['activate']);
  expect(failures[0]?.error).toMatchObject({ cause: { _tag: 'Broken', where: 'init' } });
});

test('a component that fails later is closed, shown as the server rendered it, and reported', async () => {
  const { island, failures, text } = await serverIsland(3);
  await renderer(island)(Counter, { start: 3 }, {}, { client: 'load' });
  island.querySelector<HTMLElement>('.add')?.click();
  await vi.waitFor(() => expect(text()).toBe('Count: 4'));
  expect(failures).toEqual([]);

  const logged = quiet();
  island.querySelector<HTMLElement>('.break')?.click();
  await vi.waitFor(() => expect(failures.map((failure) => failure.phase)).toEqual(['run']));
  logged.mockRestore();
  expect(text()).toBe('Count: 3');
  expect(island.hasAttribute('data-effect-ui-failed')).toBe(true);
  // The runtime is closed: the markup is the server's, and nothing answers a press.
  island.querySelector<HTMLElement>('.add')?.click();
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(text()).toBe('Count: 3');
});

test('a client-only component that fails leaves the fallback in place', async () => {
  const island = document.createElement('astro-island');
  island.innerHTML = '<p>Loading the counter</p>';
  document.body.replaceChildren(island);
  breaks.init = true;
  const logged = quiet();
  await expect(renderer(island)(Counter, { start: 1 }, {}, { client: 'only' })).rejects.toThrow(
    'The Counter island failed.',
  );
  breaks.init = false;
  logged.mockRestore();
  expect(island.innerHTML).toBe('<p>Loading the counter</p>');
  expect(island.hasAttribute('data-effect-ui-failed')).toBe(true);
});

test('reset mode rebuilds a kept island only when its props change', async () => {
  const renderer = makeClientRenderer({ propsChange: 'reset' });
  const { island, text } = await serverIsland(3);
  const first = renderer(island)(Counter, { start: 3 }, {}, { client: 'load' });
  await first;
  island.querySelector<HTMLElement>('.add')?.click();
  await vi.waitFor(() => expect(text()).toBe('Count: 4'));

  // Astro writes the attribute on every navigation that keeps the island.
  expect(renderer(island)(Counter, { start: 3 }, {}, { client: 'load' })).toBe(first);
  expect(text()).toBe('Count: 4');

  island.setAttribute('props', JSON.stringify({ start: [0, 10] }));
  await renderer(island)(Counter, { start: 10 }, {}, { client: 'load' });
  expect(text()).toBe('Count: 10');
  expect(island.querySelector('script[data-effect-ui-state]')).toBeNull();
  island.querySelector<HTMLElement>('.add')?.click();
  await vi.waitFor(() => expect(text()).toBe('Count: 11'));
  island.dispatchEvent(new Event('astro:unmount'));
});

test('a component with no client directive that renders nothing stops a build, not a request', async () => {
  const prerendering = { result: { createAstro: () => ({ isPrerendered: true }) } };
  // The request's line goes through Effect's logger, in the runtime the app provides.
  const lines: Array<unknown> = [];
  const capture = Logger.make<unknown, void>(({ message }) => {
    lines.push(message);
  });
  const logging = makeServerRenderer({ layer: Logger.layer([capture]) });
  breaks.init = true;
  const built = renderToStaticMarkup.call(prerendering, Counter, { start: 1 }, {}, undefined);
  await expect(built).rejects.toThrow(
    'Counter rendered nothing on the server and has no client directive.',
  );
  const { renderToStaticMarkup: renderLogged } = logging;
  const served = await renderLogged(Counter, { start: 1 }, {}, undefined);
  breaks.init = false;
  expect(served.html).not.toContain('<p>');
  expect(lines.flat()).toContain(
    '[astro-effect-ui] Counter rendered nothing on the server and has no client directive.',
  );

  // With a directive the browser builds it, so neither a build nor a request is stopped.
  breaks.init = true;
  const silenced = quiet();
  const island = await renderToStaticMarkup.call(
    prerendering,
    Counter,
    { start: 1 },
    {},
    hydrating,
  );
  breaks.init = false;
  silenced.mockRestore();
  expect(island.html).toContain('data-effect-ui-root');
  expect(island.html).toContain('data-effect-ui-deferred');
});

const Detail = Html.component({
  name: 'Detail',
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    if (breaks.detail) throw new Broken({ where: 'view' });
    return h.p('Detail');
  },
});

const Page = Html.component({
  name: 'Page',
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => h.div.children(h.h1('Page'), Detail(h, { fallback: () => h.p('Unavailable') })),
});

test('a child that fails on the server, with no client directive, stops a build and is logged', async () => {
  const prerendering = { result: { createAstro: () => ({ isPrerendered: true }) } };
  const lines: Array<unknown> = [];
  const capture = Logger.make<unknown, void>(({ message }) => {
    lines.push(message);
  });
  const logging = makeServerRenderer({ layer: Logger.layer([capture]) });
  const whole = await renderToStaticMarkup.call(prerendering, Page, {}, {}, undefined);
  expect(whole.html).toContain('<p>Detail</p>');

  breaks.detail = true;
  const silenced = quiet();
  // The page itself rendered, so the model is there: only the failure list says a part is missing.
  await expect(renderToStaticMarkup.call(prerendering, Page, {}, {}, undefined)).rejects.toThrow(
    'Page failed on the server at /Page/Detail[] and has no client directive.',
  );
  const { renderToStaticMarkup: renderLogged } = logging;
  const served = await renderLogged(Page, {}, {}, undefined);
  const interactive = await renderToStaticMarkup(Page, {}, {}, hydrating);
  breaks.detail = false;
  silenced.mockRestore();
  expect(served.html).toContain('Unavailable');
  expect(interactive.html).toContain('Unavailable');
  expect(interactive.html).not.toContain('data-effect-ui-deferred');
  expect(lines.flat()).toContain(
    '[astro-effect-ui] Page failed on the server at /Page/Detail[] and has no client directive.',
  );
});

test('a failed reset keeps an accessible failure view', async () => {
  const { island } = await serverIsland(3);
  const mount = makeClientRenderer({ propsChange: 'reset' })(island);
  await mount(Counter, { start: 3 }, {}, { client: 'load' });
  breaks.init = true;
  const logged = quiet();
  island.setAttribute('props', 'next');
  const updated = mount(Counter, { start: 10 }, {}, { client: 'load' });
  await expect(updated).rejects.toThrow('The Counter island failed.');
  breaks.init = false;
  logged.mockRestore();
  expect(island.querySelector('[role=alert]')?.textContent).toBe('This part could not load.');
  island.dispatchEvent(new Event('astro:unmount'));
});

test('failed adoption restores an unfinished native edit without changing the form reset value', async () => {
  const { island } = await serverIsland(3);
  const form = document.createElement('form');
  island.replaceWith(form);
  form.append(island);
  const root = island.querySelector('[data-effect-ui-root]')!;
  root.innerHTML =
    '<input type="text" value="original"><textarea>default</textarea><input type="password">';
  const input = () => form.querySelector<HTMLInputElement>('input[type=text]')!;
  const note = () => form.querySelector('textarea')!;
  input().value = 'draft';
  note().value = 'unfinished';
  form.querySelector<HTMLInputElement>('input[type=password]')!.value = 'private';
  note().dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
  const logged = quiet();
  breaks.init = true;
  onTestFinished(() => {
    breaks.init = false;
    logged.mockRestore();
  });
  await expect(renderer(island)(Counter, { start: 3 }, {}, { client: 'load' })).rejects.toThrow();
  expect(input().value).toBe('draft');
  expect(note().value).toBe('unfinished');
  expect(form.querySelector<HTMLInputElement>('input[type=password]')!.value).toBe('');
  expect(root.innerHTML).not.toContain('draft');
  form.reset();
  expect(input().value).toBe('original');
  expect(note().value).toBe('default');
});

test.each(['', '  <!-- Astro marker -->'])(
  'a failed client-only start announces the failure with blank fallback %s',
  async (markup) => {
    const island = document.createElement('astro-island');
    island.innerHTML = markup;
    document.body.replaceChildren(island);
    const logged = quiet();
    breaks.init = true;
    onTestFinished(() => {
      breaks.init = false;
      logged.mockRestore();
    });
    await expect(renderer(island)(Counter, { start: 3 }, {}, { client: 'only' })).rejects.toThrow();
    expect(island.querySelector('[role=alert]')?.textContent).toBe('This part could not load.');
  },
);
