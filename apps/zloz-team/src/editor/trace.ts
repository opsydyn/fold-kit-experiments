import { Effect } from 'effect';
import { HttpTraceContext } from 'effect/http';

/**
 * The W3C `traceparent` header for the span this effect runs in.
 *
 * A Command run has a span whether or not a tracer is configured, so a request made from
 * one can carry its trace to the server. With no span there is nothing to send.
 */
export const traceHeaders = Effect.currentSpan.pipe(
  Effect.map((span): Readonly<Record<string, string>> => {
    const { traceparent } = HttpTraceContext.toHeaders(span);
    return traceparent === undefined ? {} : { traceparent };
  }),
  Effect.orElseSucceed((): Readonly<Record<string, string>> => ({})),
);
