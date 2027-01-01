import { Effect, Layer, Schema } from 'effect';
import { Html } from 'effect/ui/html';
import { expect, test, vi } from 'vitest';

import { makeServerRenderer } from '../src/server';

const Page = Html.component({
  name: 'Page',
  props: Schema.Struct({ name: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: () => null,
  view: (h) => h.p(h.props.name),
});

test('bound shared startup, release failed acquisitions and allow the next request to retry', async () => {
  const acquire = vi.fn();
  const release = vi.fn();
  const acquired = Effect.sync(() => acquire());
  const layer = Layer.effectDiscard(
    Effect.gen(function* () {
      yield* Effect.acquireRelease(acquired, () => Effect.sync(() => release()));
      if (acquire.mock.calls.length === 1) yield* Effect.sleep(250);
    }),
  );
  const renderer = makeServerRenderer({ layer, budget: 25 });
  const { renderToStaticMarkup } = renderer;
  const serve = (name: string) => renderToStaticMarkup(Page, { name }, {});
  const first = await Promise.allSettled([serve('a'), serve('b')]);
  expect(first.map((r) => r.status)).toEqual(['rejected', 'rejected']);
  expect(acquire).toHaveBeenCalledTimes(1);
  expect(release).toHaveBeenCalledTimes(1);
  const pages = await Promise.all([serve('c'), serve('d')]);
  expect(pages.map((p) => p.html)).toEqual([
    expect.stringContaining('<p>c</p>'),
    expect.stringContaining('<p>d</p>'),
  ]);
  expect(acquire).toHaveBeenCalledTimes(2);
  await renderer.dispose();
  await renderer.dispose();
  expect(release).toHaveBeenCalledTimes(2);
});

test('one aborted request leaves shared startup available to its peer', async () => {
  const renderer = makeServerRenderer({ layer: Layer.effectDiscard(Effect.sleep(60)) });
  const abort = new AbortController();
  const { renderToStaticMarkup } = renderer;
  const first = renderToStaticMarkup.call(
    { result: { request: new Request('https://example.org', { signal: abort.signal }) } },
    Page,
    { name: 'first' },
    {},
  );
  const second = renderToStaticMarkup(Page, { name: 'second' }, {});
  abort.abort();
  await expect(first).rejects.toBeDefined();
  expect((await second).html).toContain('<p>second</p>');
  await renderer.dispose();
});

test('a refined prop fails with a safe field path before rendering', async () => {
  const Counter = Html.component({
    name: 'Count',
    props: Schema.Struct({ start: Schema.Int }),
    message: Schema.Never,
    model: Schema.Null,
  }).make({
    init: () => null,
    update: () => null,
    view: (h) => h.p('counter'),
  });
  const { renderToStaticMarkup } = makeServerRenderer();
  await expect(
    renderToStaticMarkup(Counter, { start: 9876.5 }, {}, undefined),
  ).rejects.toMatchObject({ message: 'Invalid props for Count at start.' });
});

test('server disposal closes the shared Layer once and a new generation starts cleanly', async () => {
  const open = vi.fn();
  const close = vi.fn();
  const start = Effect.sync(() => open());
  const resource = Effect.acquireRelease(start, () => Effect.sync(() => close()));
  const renderer = makeServerRenderer({ layer: Layer.effectDiscard(resource) });
  const { renderToStaticMarkup } = renderer;
  const serve = (name: string) => renderToStaticMarkup(Page, { name }, {});
  await Promise.all([serve('first'), serve('second')]);
  expect(open).toHaveBeenCalledTimes(1);
  await Promise.all([renderer.dispose(), renderer.dispose()]);
  expect(close).toHaveBeenCalledTimes(1);
  expect((await serve('fresh')).html).toContain('<p>fresh</p>');
  expect(open).toHaveBeenCalledTimes(2);
  await renderer.dispose();
  expect(close).toHaveBeenCalledTimes(2);
});
