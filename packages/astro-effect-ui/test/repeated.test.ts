import { Schema } from 'effect';
import type { Component } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { beforeEach, expect, onTestFinished, test, vi } from 'vitest';

import renderer, { makeClientRenderer } from '../src/client';
import server from '../src/server';

const hydrating = { hydrate: 'load', displayName: 'Field', astroStaticSlot: true } as const;

const definition = {
  name: 'Field',
  model: Schema.Null,
  message: Schema.Never,
  props: Schema.Struct({ label: Schema.String }),
} as const;

const Field = Html.component(definition).make({
  init: () => null,
  update: ({ model }) => model,
  view: (h) =>
    h.div.children(
      h.label.attr('for', h.id('input')).children(h.props.label),
      h.input.id(h.id('input')),
    ),
});

const Slotted = Html.component({ ...definition, slots: ['default'] }).make({
  init: () => null,
  update: ({ model }) => model,
  view: (h) =>
    h.div.children(
      h.label.attr('for', h.id('input')).children(h.props.label, h.slots.default),
      h.input.id(h.id('input')),
    ),
});

type Slots = Record<string, string>;

/** What Astro calls the server renderer on: every page has its own `result`. */
const page = (pathname = '/', isPrerendered = true) => ({
  result: { pathname, createAstro: () => ({ isPrerendered }) },
});
type Page = ReturnType<typeof page>;

async function serverIsland(on: Page, component: Component.Any, label: string, slots: Slots = {}) {
  const { renderToStaticMarkup } = server;
  const { html } = await renderToStaticMarkup.call(on, component, { label }, slots, hydrating);
  const island = document.createElement('astro-island');
  island.innerHTML = html;
  document.body.append(island);
  return island;
}

async function browserIsland(label: string) {
  const island = document.createElement('astro-island');
  document.body.append(island);
  await renderer(island)(Field, { label }, {}, { client: 'only' });
  return island;
}

const idOf = (island: Element) => island.querySelector('input')?.id;
const distinct = (islands: ReadonlyArray<Element>) => new Set(islands.map(idOf)).size;

beforeEach(() => document.body.replaceChildren());

test.each<[string, Component.Any, Slots]>([
  ['a component', Field, {}],
  ['a component with slots', Slotted, { default: '<b>Hint</b>' }],
])('copies of %s on one page have their own element ids', async (_, component, slots) => {
  const shared = page();
  const one = await serverIsland(shared, component, 'One', slots);
  const two = await serverIsland(shared, component, 'Two', slots);
  expect(distinct([one, two])).toBe(2);

  // Hydration reads the key from the state, so the ids stay as the server wrote them.
  const rendered = [idOf(one), idOf(two)];
  await renderer(one)(component, { label: 'One' }, slots, { client: 'load' });
  await renderer(two)(component, { label: 'Two' }, slots, { client: 'load' });
  expect([idOf(one), idOf(two)]).toEqual(rendered);
  expect(two.querySelector('label')?.getAttribute('for')).toBe(idOf(two));
});

const firstId = async (on: Page) => idOf(await serverIsland(on, Field, 'One'));

test('a prerendered page has the same ids in every build, and no other page has them', async () => {
  const id = await firstId(page('/a/'));
  expect(await firstId(page('/a/'))).toBe(id);
  expect(await firstId(page('/b/'))).not.toBe(id);
});

test.each([
  ['in production two requests for a path share no ids', false],
  ['in development they do, so hot reload finds the state it saved', true],
])('%s', async (_, development) => {
  vi.stubEnv('DEV', development);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const ids = [await firstId(page('/a/', false)), await firstId(page('/a/', false))];
  expect(new Set(ids).size).toBe(development ? 1 : 2);
});

test('islands built in the browser take no id the server or each other uses', async () => {
  const rendered = await serverIsland(page(), Field, 'One');
  const built = [await browserIsland('Two'), await browserIsland('Three')];
  expect(distinct([rendered, ...built])).toBe(3);
});

test('a kept island rebuilt with new props does not take the ids of another copy', async () => {
  const shared = page();
  const one = await serverIsland(shared, Field, 'One');
  const two = await serverIsland(shared, Field, 'Two');
  const mount = makeClientRenderer({ propsChange: 'reset' })(two);
  await mount(Field, { label: 'Two' }, {}, { client: 'load' });
  two.setAttribute('props', '{"label":[0,"New"]}');
  await mount(Field, { label: 'New' }, {}, { client: 'load' });
  expect(two.querySelector('label')?.textContent).toBe('New');
  expect(distinct([one, two])).toBe(2);
});
