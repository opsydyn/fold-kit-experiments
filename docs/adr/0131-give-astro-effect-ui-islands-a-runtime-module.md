# ADR 0131 — Give Astro Effect UI islands a runtime module

Proposed on 2026-11-28 for `@opsydyn/astro-effect-ui`. Not built. It needs a decision on
the two questions at the end before any work starts.

## Context

The renderer runs every island with nothing but Effect's default runtime. The
[review of the renderer](0130-make-astro-effect-ui-islands-fail-visibly-and-load-ahead.md)
fixed what could be fixed inside that limit. What is left all comes from one gap: an
application has no place to tell the renderer anything.

- **Services.** `asIslandComponent` asserts by cast that a component needs only the HTML
  host (`packages/astro-effect-ui/src/component.ts`). `astroComponent` accepts any
  component, so one that needs an HTTP client or a feature-flag service type-checks and
  then fails when it renders.
- **One runtime per island.** `client.ts` calls `Effect.runPromise` for each island. Two
  islands that need the same client each build their own, and nothing is shared between
  them: not a connection, a tracer, or a logger.
- **The server wait.** `HtmlServer.renderToHtml` waits up to 500 ms for an island's
  Layers and queries. The renderer passes no `budget`, so a page cannot shorten or
  lengthen it.
- **Failure views.** ADR 0130 restores the server's markup when a root fails. An
  application cannot show its own message instead.
- **Reporting.** In the browser a failure is a DOM event (`effect-ui:error`). On the
  server it is a line on `console.error`. Neither reaches a tracer or an error service
  without the application wiring it by hand, and the server has no hook at all.

Integration options cannot carry any of this. `effectUi({ ... })` runs in the Astro
config, and the renderer's server and client entries are separate modules that Astro
loads by path. A Layer or a function in the config never reaches them.

## Proposal

`effectUi` takes the paths of two modules the application owns:

```ts
effectUi({
  runtime: { server: './src/effect-ui.server.ts', client: './src/effect-ui.client.ts' },
});
```

Each default-exports a description built with a helper from the package:

```ts
// src/effect-ui.client.ts
import { defineClientRuntime } from '@opsydyn/astro-effect-ui/runtime';

export default defineClientRuntime({
  layer: ClientLive, // built once for the page, shared by every island
  fallback: (failure, h) => h.p.class('island-failed').children('This part could not load.'),
  onError: (failure) => reportToTelemetry(failure), // an Effect, run in the page's runtime
});
```

```ts
// src/effect-ui.server.ts
import { defineServerRuntime } from '@opsydyn/astro-effect-ui/runtime';

export default defineServerRuntime({
  layer: ServerLive, // built once for the server process or isolate
  budget: '200 millis', // how long a render waits for Layers and queries
  onError: (failure) => reportToTelemetry(failure),
});
```

How it is wired:

1. The integration registers a Vite plugin with two virtual modules,
   `virtual:astro-effect-ui/server` and `virtual:astro-effect-ui/client`. Each re-exports
   the configured module, or an empty description when none is configured.
2. `server.ts` and `client.ts` import their virtual module and build a `ManagedRuntime`
   from its `layer` on first use. Every render and every island runs in it.
3. `budget`, `fallback` and `onError` are passed to `renderToHtml`, `mountEffect` and
   `hydrateEffect`, or called where ADR 0130 now logs or dispatches.
4. Each render and each activation is wrapped in a span named for the component, so a
   tracer in the Layer sees them.

Two modules, not one with `server` and `client` keys: a server Layer often imports code
that must never reach the browser, and separate entry points keep it out by construction
rather than by tree-shaking.

`astroComponent` then accepts a component only if the runtime provides what it needs.
The application declares its services once, by augmenting an interface the package
exports, and a component that needs anything else is a type error at the Astro boundary
instead of a failure in production.

## Consequences

- An island can use shared services, and a page builds each of them once.
- Failures have one reporting path on each side, and a tracer sees renders.
- The package gains a third entry point (`./runtime`) and a Vite plugin. An application
  that configures nothing gets today's behaviour: the virtual modules are then empty.
- The `effect-ui:error` event and the `data-effect-ui-failed` attribute from ADR 0130
  stay. `onError` is called as well, not instead.
- The server runtime lives as long as the process. On Cloudflare Workers that is the
  isolate, so a Layer must not hold request data.

## Not covered

- **A shared query cache.** Effect UI gives each mount its own cache and does not let an
  application provide one. Two islands that watch the same query fetch it twice, with or
  without this change. Sharing data between islands stays a matter of passing it as props
  from Astro, or of making the two islands one.
- **Slots.** The renderer still rejects them.

## Options considered

- **Functions in `effectUi({ ... })`.** They do not cross from the config to the
  renderer's entries, as above.
- **Providing services inside each component** with `Component.provide`. This works
  today and needs no change, but each island still builds its own copy, and it gives no
  place for a budget, a failure view or a hook.
- **One module with both sides.** Simpler to describe. It relies on the bundler dropping
  the server half from the browser build.

## Questions to decide

1. **Request-scoped services.** A render sometimes needs the current user, locale or
   trace id. Astro gives a renderer no public access to the request: the renderer reads
   prerendering from a private field today, and that is already the fragile part of it.
   Either such data keeps arriving as props, which is what "Astro owns request data" in
   `CLAUDE.md` describes and needs no new mechanism, or the server module gains a
   `request` function fed from Astro middleware through `AsyncLocalStorage`, which needs
   `nodejs_compat` on Workers. The proposal above assumes props.
2. **How strict `astroComponent` should be.** Checking requirements at the boundary
   catches a missing service at compile time, but every existing call site must then
   satisfy it. The alternative is to leave it accepting anything and rely on the failure
   handling from ADR 0130.
