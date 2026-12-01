import { expect, test } from 'bun:test';

import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { Effect, Layer, Schema } from 'effect';
import { AtomRegistry } from 'effect/reactivity';

import { BoardSettings } from '../src/board-settings/main';
import { SharedBoardTitle } from '../src/board-title';

// The board's canvas is the other island on the page. This stands in for it: it shows
// the shared title and writes one, as the canvas does when a presence reply carries a
// peer's rename.
const Message = UiSchema.TaggedEnum({
  ClickedPeerRename: { name: Schema.String, nameRevision: Schema.Number },
});
const Canvas = Html.component({
  name: 'CanvasStandIn',
  model: Schema.Null,
  message: Message,
  reads: { title: SharedBoardTitle },
}).make({
  init: () => null,
  update: ($, { name, nameRevision }) => $.run(SharedBoardTitle.set({ name, nameRevision })),
  view: (h) =>
    h.div.children(
      h.output.children(h.reads.title ? `shared: ${h.reads.title.name}` : 'shared: nothing'),
      h.button
        .on('click', Message.ClickedPeerRename({ name: 'Returns, renamed', nameRevision: 5 }))
        .children('newer'),
      h.button
        .on('click', Message.ClickedPeerRename({ name: 'An old name', nameRevision: 2 }))
        .children('older'),
    ),
});
const Page = Html.component({ name: 'Page', model: Schema.Null, message: Schema.Never }).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    h.div.children(
      BoardSettings(h, {
        key: 'settings',
        props: {
          teamId: 'team',
          diagramId: 'board',
          back: '/app/team',
          role: 'editor',
          confirmed: { name: 'Returns', nameRevision: 3 },
        },
      }),
      Canvas(h, { key: 'canvas' }),
    ),
});
const heading = Locator.attr('id', 'board-settings-title');
// The settings island also writes the page's title, and this runs without a page.
// One registry for the page, as the renderer's runtime gives every island on it.
const pageServices = Layer.merge(TestHost.layer(), AtomRegistry.layer);
const page = { title: '' };
Object.assign(globalThis, { document: page });

test('the settings and the canvas share one title, and the newer revision wins', () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Page, {});
      yield* TestHost.settle;
      // The settings island shares the title it was given, so the canvas has it too.
      yield* play.expect(heading).toHaveText('Returns');
      yield* play.expect(Locator.text('shared: Returns')).toExist();
      // A rename that reaches the canvas reaches the settings.
      yield* play.click('newer');
      yield* play.expect(heading).toHaveText('Returns, renamed');
      expect(page.title).toBe('Returns, renamed | ZLOZ');
      // An older revision arriving late changes what is shared, and not what is shown.
      yield* play.click('older');
      yield* play.expect(heading).toHaveText('Returns, renamed');
    }).pipe(Effect.scoped, Effect.provide(pageServices)),
  ));
