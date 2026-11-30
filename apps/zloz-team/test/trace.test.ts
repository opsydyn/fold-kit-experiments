import { expect, test } from 'bun:test';

import { Effect } from 'effect';

import { traceHeaders } from '../src/editor/trace';

test('a request made inside a span carries that span as its W3C trace parent', async () => {
  const seen = await Effect.runPromise(
    Effect.gen(function* () {
      const span = yield* Effect.currentSpan;
      return { span, headers: yield* traceHeaders };
    }).pipe(Effect.withSpan('save')),
  );
  expect(seen.headers).toEqual({
    traceparent: `00-${seen.span.traceId}-${seen.span.spanId}-01`,
  });
  expect(seen.headers.traceparent).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
});

test('two spans that share no parent send different traces', async () => {
  const first = await Effect.runPromise(traceHeaders.pipe(Effect.withSpan('save')));
  const second = await Effect.runPromise(traceHeaders.pipe(Effect.withSpan('save')));
  expect(first.traceparent?.slice(3, 35)).not.toBe(second.traceparent?.slice(3, 35));
});

test('with no span there is no header to send', async () => {
  expect(await Effect.runPromise(traceHeaders)).toEqual({});
});
