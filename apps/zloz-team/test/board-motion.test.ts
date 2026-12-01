import { expect, test } from 'bun:test';

import { Html } from '@effect/ui/html';
import { HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { Effect, Layer, Schema } from 'effect';
import { AtomRegistry } from 'effect/reactivity';

import { Appearance } from '../src/appearance/main';
import { SharedBoardMotion } from '../src/board-motion';

// The canvas is another island on the page. This stands in for it and shows the motion
// preference it would follow.
const Canvas = Html.component({
  name: 'CanvasStandIn',
  model: Schema.Null,
  message: Schema.Never,
  reads: { motion: SharedBoardMotion },
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => h.output.children(`canvas follows: ${h.reads.motion ?? 'nothing yet'}`),
});
const Page = Html.component({ name: 'Page', model: Schema.Null, message: Schema.Never }).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    h.div.children(
      Appearance(h, { key: 'appearance', props: { preference: 'system', motion: 'system' } }),
      Canvas(h, { key: 'canvas' }),
    ),
});
// One registry for the page, as the renderer's runtime gives every island on it.
const pageServices = Layer.merge(TestHost.layer(), AtomRegistry.layer);
// The menu saves its choice in a cookie, and this runs without a page.
const page = { cookie: '' };
Object.assign(globalThis, { document: page, location: { protocol: 'http:' } });
const motion = Locator.inside(Locator.text('Board motion'), Locator.tag('select'));

test('a motion choice in the appearance menu reaches the canvas', () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Page, {});
      yield* play.expect(Locator.text('canvas follows: nothing yet')).toExist();
      yield* play.fire(motion, 'change', { value: 'reduce' });
      yield* play.expect(Locator.text('canvas follows: reduce')).toExist();
      expect(page.cookie).toContain('zloz-team-motion=reduce');
      yield* play.fire(motion, 'change', { value: 'system' });
      yield* play.expect(Locator.text('canvas follows: system')).toExist();
    }).pipe(Effect.scoped, Effect.provide(pageServices)),
  ));
