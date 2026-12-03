// Does an outer h.lazy hit keep the h.lazy entries made INSIDE it alive (Effect UI 4.2.0)?
// FoldKit's board wrapped the whole canvas in one createLazy (`sharedCanvas`, fe2cb8f9
// main.ts:3614). If Effect UI drops nested entries on an outer hit (View.ts:2178-2194), the
// same wrapper would make the next canvas render rebuild every inner memo.
// Dev build (the miss hook is dev-only): bun teams-nested-lazy-sweep.ts
// CONTROL: the same component without the outer h.lazy never loses the inner entries.
import { Effect, Schema } from 'effect';
import { Html } from 'effect/ui/html';
import { TestHost } from 'effect/ui/testing';

const ROWS = 100;
let misses = 0;
let rowCalls = 0;
const row = (h: Html.H<any>, key: string) => {
  rowCalls += 1;
  return h.li.children(key);
};
const panel = (h: Html.H<any>, _key: 'panel', version: number) =>
  h.ul
    .attr('data-version', String(version))
    .children(Array.from({ length: ROWS }, (_, i) => h.lazy(row, `row-${i}`)));
const Msg = Schema.Union([
  Schema.Struct({ _tag: Schema.Literal('Other') }),
  Schema.Struct({ _tag: Schema.Literal('Canvas') }),
]);
const make = (outer: boolean) =>
  Html.component({
    name: 'Nested',
    model: Schema.Struct({ canvas: Schema.Number, other: Schema.Number }),
    message: Msg,
  }).make({
    init: () => ({ canvas: 0, other: 0 }),
    update: ($, message) =>
      message._tag === 'Other'
        ? { ...$.model, other: $.model.other + 1 }
        : { ...$.model, canvas: $.model.canvas + 1 },
    view: (h, model) => {
      const lazies = (h as any).store?.lazy;
      if (lazies !== undefined && !lazies.__hooked) {
        lazies.__hooked = true;
        lazies.missed = () => {
          misses += 1;
        };
      }
      return h.div
        .attr('data-other', String(model.other))
        .children(outer ? h.lazy(panel, 'panel', model.canvas) : panel(h, 'panel', model.canvas));
    },
  });
const program = Effect.gen(function* () {
  for (const outer of [true, false]) {
    const root = yield* TestHost.mount(make(outer), {});
    yield* TestHost.settle;
    const step = (tag: 'Other' | 'Canvas') =>
      Effect.gen(function* () {
        misses = 0;
        rowCalls = 0;
        root.send({ _tag: tag });
        yield* TestHost.settle;
        return `${tag}: misses=${misses} rowCalls=${rowCalls}`;
      });
    const log: Array<string> = [];
    log.push(yield* step('Canvas'));
    log.push(yield* step('Canvas'));
    log.push(yield* step('Other'));
    log.push(yield* step('Canvas'));
    log.push(yield* step('Canvas'));
    console.log(
      outer ? 'outer h.lazy around the panel:' : 'CONTROL no outer h.lazy:',
      log.join(' | '),
    );
  }
});
await Effect.runPromise(
  program.pipe(Effect.scoped, Effect.provide(TestHost.layer())) as Effect.Effect<void>,
);
