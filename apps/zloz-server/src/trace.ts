import { Option } from 'effect';
import { Headers, HttpTraceContext } from 'effect/http';

/**
 * The span a request says it continues, from its W3C `traceparent` header.
 *
 * The header is the caller's word and grants nothing: it only names the trace a span
 * made here will join. One that is missing or malformed gives no parent, and the work
 * starts a trace of its own.
 */
export const requestParent = (request: Request) =>
  Option.getOrUndefined(
    HttpTraceContext.w3c(
      Headers.fromInput({ traceparent: request.headers.get('traceparent') ?? '' }),
    ),
  );
