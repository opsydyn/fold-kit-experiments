# Tracing one Teams assessment save

A spike from 30 November 2026, on Effect UI snapshot `6679263`. The roadmap asks for one
trace ID from the browser Command, through the Worker's write, to the confirmed refresh.
This establishes what already exists, what is missing, and which choices have to be made
before it is built.

**Finding: the browser half needs less than the roadmap says, and the rest waits on two
decisions.**

## What a Command run already has

[`experiments/teams-save-trace/probe.ts`](https://github.com/opsydyn/fold-kit-experiments/blob/main/experiments/teams-save-trace/probe.ts)
mounts a component on Effect UI's test host with Effect's default tracer and nothing
configured, and runs three Commands:

```
save   header=00-6785…11db-4696…d1af-01   span=6785…11db/4696…d1af   mapped=6785…11db/4696…d1af
later  trace=6785…11db
later  trace=7c17…818a
```

- **A run has a span with no tracer set up.** `Effect.currentSpan` inside the Command
  gives a trace ID and a span ID, and `HttpTraceContext.toHeaders` turns it into a W3C
  `traceparent` header.
- **The result's mapper is given the same span.** `Command.map(command, (result, span) =>
  …)` receives the coordinates the run had, as plain data a Model can hold.
- **A later Command can continue the trace.** `Command.withParentSpan(next, span)` ran
  the second Command in the first one's trace.
- **An unrelated action starts its own.** The third line is a different trace ID.

So the roadmap's first change is not needed for the IDs to exist or to travel: Teams does
not have to register a client runtime module, and the save does not have to move from
`fetch` to an HTTP client. Adding one header from the current span is enough. A runtime
module is needed only to send spans somewhere.

## What is missing

1. **The save sends no trace context.** `SubmitAssessmentSave` calls `fetch` with a
   content type and nothing else.
2. **The Worker starts no span from the request.** `apps/zloz-server` routes with plain
   functions and a regular expression, and reads no trace header. It does run the write
   as an Effect (`diagram.runtime.saveAssessment`), so a parent taken from the header
   with `HttpTraceContext.fromHeaders` could be attached there with
   `Effect.withParentSpan`.
3. **The confirmed refresh is not a reply to the save.** It arrives on the live feed,
   to every connected client. For it to belong to the save's trace, the trace ID has to
   travel with the stored record or with the feed frame, which is a change to a stored
   shape or to the protocol.
4. **Nothing receives a span.** Neither the browser nor the Worker has an exporter, so
   today a trace is two IDs that nobody can look up.

## Decisions before building

- **Where spans go.** The choices are an OTLP endpoint for both sides, the Worker's own
  log line carrying the trace ID, or nothing yet. Without one of these, the work is
  propagation that cannot be observed outside a test.
- **Whether the trace ID is stored.** Carrying it to the confirmed refresh means adding
  it to the assessment record or the feed frame. The alternative is to end the trace at
  the Worker's reply and treat the refresh as its own event.

## A first step that needs neither

Send `traceparent` on the save from the Command's span, and have the Worker attach it
as the parent of the write. A test can assert the header's trace ID on the request and
that a second, unrelated action sends a different one. It changes one request header and
no stored data. It was not built here: it touches the save path of the most used app,
and is worth doing once it is known where the spans will go.

## What was built

The first step, later the same day:

- The save builds its `traceparent` header from the span its Command runs in.
- The Worker reads the header and runs the write in a span whose parent it names. A
  header that is missing or malformed gives no parent, and the write starts its own
  trace. The header grants nothing: it only names a trace.
- In a browser against the real stack, two saves by two users each sent a valid header,
  with different trace IDs, and both saves were accepted.

Neither decision above is made, so the spans still go nowhere.

## Limits

- The probe ran on the test host, not in a browser, and not against Teams' own
  component.
- The Worker side is read from the source. No header was sent to it.
