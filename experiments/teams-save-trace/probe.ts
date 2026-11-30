// What a Command run knows about its trace, with Effect's default tracer and no exporter.
// Run from the repository root: bun experiments/teams-save-trace/probe.ts
import { Command, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlPlay } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { Effect, Schema } from 'effect';
import { HttpTraceContext } from 'effect/http';

const Span = Schema.Struct({ traceId: Schema.String, spanId: Schema.String });
const Message = UiSchema.TaggedEnum({
  ClickedSave: {},
  ClickedOther: {},
  Sent: { header: Schema.String, inside: Span, context: Command.SpanContext },
  Refreshed: { inside: Span },
});
const none = { traceId: 'none', spanId: 'none' };
// What the save would put on its request: the W3C header for the span it runs in.
const Save = Command.make('Save', { args: {} }, () =>
  Effect.gen(function* () {
    const span = yield* Effect.currentSpan;
    return {
      header: HttpTraceContext.toHeaders(span).traceparent ?? '',
      inside: { traceId: span.traceId, spanId: span.spanId },
    };
  }).pipe(Effect.orElseSucceed(() => ({ header: 'no span', inside: none }))),
);
const Refresh = Command.make('Refresh', { args: {} }, () =>
  Effect.currentSpan.pipe(
    Effect.map(({ traceId, spanId }) => Message.Refreshed({ inside: { traceId, spanId } })),
    Effect.orElseSucceed(() => Message.Refreshed({ inside: none })),
  ),
);
const Probe = Html.component({
  name: 'Probe',
  model: Schema.Array(Schema.String),
  message: Message,
}).make({
  init: () => [],
  update: ($, message) =>
    Message.match(message, {
      ClickedSave: () =>
        $.set($.model).run(
          Command.map(Save.make({}), (sent, context) => Message.Sent({ ...sent, context })),
        ),
      ClickedOther: () => $.set($.model).run(Refresh.make({})),
      Sent: ({ header, inside, context }) =>
        $.set([
          ...$.model,
          `save header=${header} span=${inside.traceId}/${inside.spanId} mapped=${context.traceId}/${context.spanId}`,
        ]).run(Command.withParentSpan(Refresh.make({}), context)),
      Refreshed: ({ inside }) => $.set([...$.model, `later trace=${inside.traceId}`]),
    }),
  view: (h, model) =>
    h.div.children(
      h.button.on('click', Message.ClickedSave()).children('save'),
      h.button.on('click', Message.ClickedOther()).children('other'),
      ...model.map((line) => h.p.children(line)),
    ),
});

// oxlint-disable-next-line linteffect/no-effect-wrapper-alias -- One probe run.
const run = Effect.gen(function* () {
  const play = yield* HtmlPlay.make(Probe, {});
  yield* play.click('save');
  yield* TestHost.settle;
  yield* play.click('other');
  yield* TestHost.settle;
  return play.root.model();
}).pipe(Effect.scoped, Effect.provide(TestHost.layer()));

console.log((await Effect.runPromise(run)).join('\n'));
