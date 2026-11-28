# ADR 0131 — Give Astro Effect UI islands a runtime module

Accepted on 2026-11-28 for `@opsydyn/astro-effect-ui`. The apps consume the renderer
from npm, so this reaches them when it is next published.

## Context

The renderer ran every island with nothing but Effect's default runtime. The
[review of the renderer](0130-make-astro-effect-ui-islands-fail-visibly-and-load-ahead.md)
fixed what could be fixed inside that limit. What was left all came from one gap: an
application had no place to tell the renderer anything.

- **Services.** `asIslandComponent` asserted by cast that a component needs only the
  HTML host, and `astroComponent` accepted any component. One that issued a
  `Command.Service` type-checked and then failed when it ran.
- **One runtime per island.** Each island ran on its own. Two islands that needed the
  same client each built it, and shared no connection, tracer or logger.
- **The server wait.** `HtmlServer.renderToHtml` waits up to 500 ms for an island's
  Layers and queries, and the renderer passed no `budget`.
- **Failure views and reporting.** ADR 0130 restores the server's markup when a root
  fails and raises a DOM event. An application could not show its own message, or send
  the failure anywhere without wiring the event by hand.

Integration options cannot carry any of this. `effectUi({ ... })` runs in the Astro
config, and the renderer's server and client entries are separate modules that Astro
loads by path. A Layer or a function in the config never reaches them.

## Decision

1. **The app names its services once.** `defineIslands<Services>()`, from
   `@opsydyn/astro-effect-ui/runtime`, returns an `astroComponent` and two functions
   that describe a runtime. All three are typed by the same service set.
2. **`astroComponent` is strict.** A component is accepted only when the HTML host and
   the named services cover its requirements. Otherwise the call is a type error whose
   one property names what is missing. The plain `astroComponent` accepts only a
   component that needs nothing. Requirements typed as `any` are let through.
3. **Each side has a runtime module.** `effectUi({ runtime: { server, client } })`
   takes two paths. Each module default-exports a description: a `layer`, and on the
   server a `budget`, on the client a `fallback` view and an `onError` hook. A layer
   is required as soon as a service is named, and must provide all of them.
4. **The renderer is made with it.** For a side with a module the integration writes
   an entry file into Astro's code generation directory. It imports this package's
   renderer factory and the app's module, and exports the renderer made from both.
   Astro is given that file as the entry. A side with no module keeps the package's
   own entry.
5. **One runtime on each side.** The layer becomes a `ManagedRuntime`: built when the
   first island on a page starts, or on the first render of a server process, and
   shared from then on. With no layer, effects run as before, with no runtime to build.
6. **Request data stays in props.** An island runs twice: on the server, and again in
   the browser, where `init` is replayed and no request exists. Whatever it needs from
   a request has to be serialised across, and that is what props are. The server
   layer is process-wide.
7. **Effect's own channels carry the reporting.** Renders and activations are wrapped
   in spans. The renderer's log line for a component that rendered nothing goes
   through `Effect.logError`. A tracer or logger in the layer therefore sees both. On
   the client `onError` runs in the page's runtime, as well as the `effect-ui:error`
   event.

Two modules, not one with `server` and `client` keys: a server layer often imports
code that must never reach the browser, and separate entry points keep it out by
construction rather than by tree-shaking.

## Evidence

- A strict type patched into the installed renderer: 0 errors across the 114 call
  sites of Web, three-promo, promo, tech-radar and zloz-promo, and a component that
  issues an unprovided `Command.Service` rejected at the call. Three 3D roots have
  requirements typed `any`, which is why those are let through.
- The Astro 5, 6 and 7 compatibility builds use a runtime module on each side. They
  check that the server layer was built and that the client module is in the bundle.
- In Chromium, an island that issues a service command got its answer from the layer
  of the client module.
- Unit tests: one layer build for two islands, a configured fallback shown in place of
  a failed island, the hook run, and the two type errors.

## Consequences

- An island can use shared services, and a page builds each of them once.
- A missing service is a compile error at the Astro boundary, with the service named.
- The package gains a `./runtime` entry point. An app that configures nothing gets the
  earlier behaviour and pays for no runtime.
- With a configured `fallback`, a failed island's runtime stays alive to show it. With
  none, the island is closed and restored, as ADR 0130 decided.
- The server runtime lives as long as the process. On Cloudflare Workers that is the
  isolate, so a layer must not hold request data.
- `@effect/ui` is now a peer dependency, so the renderer and the app's components
  cannot end up on two copies. Its range is `*`: Effect UI has no npm releases yet.

## Not covered

- **A shared query cache.** Effect UI gives each mount its own cache and does not let
  an application provide one. Two islands that watch the same query fetch it twice.
  Sharing data between islands stays a matter of passing it as props from Astro, or of
  making the two islands one.
- **Trace context from the request.** Spans start a new trace on the server. Joining
  the request's trace needs the request, which Astro does not give a renderer.

## Options considered

- **Functions in `effectUi({ ... })`.** They do not cross from the config to the
  renderer's entries.
- **Virtual modules** for the two descriptions. The renderer's files would then import
  an id only a Vite plugin can resolve, which the package's tests and build would each
  have to supply. A generated file is plain to all of them.
- **Request-scoped services** through `AsyncLocalStorage` and middleware. They would
  serve only components that never hydrate, and need `nodejs_compat` on Workers.
- **Declaring services by augmenting an interface.** It works, but it is global, and
  it does not tie the two layers to the declaration.
