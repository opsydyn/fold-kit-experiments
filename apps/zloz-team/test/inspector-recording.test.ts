import { expect, test } from 'bun:test';

import { MessageLog } from '@effect/ui';
import { Inspector } from '@effect/ui-devtools';
import { Html } from '@effect/ui/html';
import { HtmlPlay } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { Effect, Schema } from 'effect';

import { Message } from '../src/editor/main';
import { notRecorded } from '../src/inspector-recording';

// The board's own message schema, in a component that only counts: what matters here is
// what the inspector keeps of a log, and the log is made of these messages.
const Board = Html.component({ name: 'BoardLog', model: Schema.Number, message: Message }).make({
  init: () => 0,
  update: ($) => $.model + 1,
  view: (h, count) =>
    h.div.children(
      h.button.on('click', Message.ClickedRename()).children('rename'),
      h.button
        .on('click', Message.ObservedEditorInput({ event: { type: 'PointerMoved' } }))
        .children('move'),
      h.p.children(String(count)),
    ),
});
const SIZE = 60;
const MOVES = 200;

/** The message tags the inspector still holds after an edit and then a long drag. */
// oxlint-disable-next-line linteffect/no-effect-wrapper-alias -- Each test mounts its own board.
const kept = (exclude: ReadonlyArray<string>) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Board, {});
      yield* play.click('rename');
      for (let move = 0; move < MOVES; move += 1) yield* play.click('move');
      const encoder = MessageLog.makeEncoder();
      const inspector = Inspector.make({ size: SIZE, exclude });
      inspector.ingest(play.root.log().map((entry) => encoder.encode(entry)));
      const entries = inspector.sessions().flatMap((session) => session.entries());
      return {
        held: entries.length,
        tags: new Set(
          entries.flatMap((entry) =>
            entry._tag === 'Update'
              ? [JSON.stringify(entry.message).match(/"_tag":"(\w+)"/)?.[1] ?? '']
              : [],
          ),
        ),
      };
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer({ logSize: 2000 }))),
  );

test('a drag pushes an earlier edit out of the inspector when canvas input is recorded', async () => {
  const { held, tags } = await kept([]);
  expect(held).toBe(SIZE);
  expect([...tags]).toEqual(['ObservedEditorInput']);
});

test('the edit stays in view with the tags Teams leaves out', async () => {
  const { held, tags } = await kept(notRecorded);
  expect(held).toBeLessThan(SIZE);
  expect(tags.has('ClickedRename')).toBe(true);
  expect(tags.has('ObservedEditorInput')).toBe(false);
});
