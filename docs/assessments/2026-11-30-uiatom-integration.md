# Review: Effect UI's Atom integration

A review of `UiAtom` as of Effect UI `6679263`, written on 30 November 2026: what it is,
what it changes for this repository, and where it should and should not be used.

**Verdict: adopt it for state that two islands on one page share, starting with two cases
in Teams. Do not use it for a component's own state, or for Złóż's graph.**

The decision is recorded in
[ADR 0135](../adr/0135-share-state-between-islands-with-atoms.md).

## What it is

`UiAtom.share(atom, { name, schema })` turns an Effect Atom into something a component
can list in `reads`. The component re-renders when the Atom changes, and writes it with
`Shared.set(value)`, a Command. `UiAtom.family` does the same for an `Atom.family`, with
each reader choosing its member from its Model and props.

Three properties set it apart from an owner component:

- **There is no owner above the reader.** A reader takes the value from the
  `AtomRegistry` in its own services. Two components with nothing in common but a
  registry see the same value.
- **Writes are Commands.** `Count.set` shows in the message log, the inspector and a
  `Story` under the owner's name, with its value.
- **A reader fails loudly without a registry.** It does not render a default.

Upstream covers it with tests for reading and writing through the reader's registry, a
reader under a Layer that is still building, a reader that fails to bind, a registry that
changes under a reader, and a family reader moving between members.

## What it changes here

An Astro page's islands are separate roots. Nothing is above them, so no component can
own state for two of them, and until now they could only signal each other through the
DOM. Teams does this twice on its board page:

| Signal            | Between                             | How                                                   |
| ----------------- | ----------------------------------- | ----------------------------------------------------- |
| Board title       | The shell's settings and the canvas | A `CustomEvent` on `window`, decoded with a Schema    |
| Motion preference | The appearance menu and the canvas  | A `CustomEvent` on `document`, read in a subscription |

Each needs an event name, a publisher, a subscription, a decoder and a message for the
result, on both sides. An island that hydrates after an event was sent never sees it, so
both islands are also given the starting value as a prop.

The renderer already supplies what an Atom needs. Every island on a page runs in the one
client runtime the renderer builds ([ADR 0131](../adr/0131-give-astro-effect-ui-islands-a-runtime-module.md)),
so a registry in that runtime's layer is shared by all of them.

## What was checked

[`packages/astro-effect-ui/test/atoms.test.ts`](https://github.com/opsydyn/fold-kit-experiments/blob/main/packages/astro-effect-ui/test/atoms.test.ts)
renders islands through the renderer's own server and client entries, with
`AtomRegistry.layer` as the runtime layer on each side and no change to the renderer:

- **Two islands share one Atom.** A press in one updates the other, in both directions.
- **A late island joins at the current value.** One hydrated after two writes shows 2,
  where its server markup said 0. An event bus would have left it at 0.
- **Without a server registry the island is left to the browser.** The server logs the
  reader's failure and sends an empty root, which the client then draws. The types
  prevent this: `defineIslands<AtomRegistry>()` requires a layer on each side.

## Where it fits

- **State two islands share, changed in the browser.** The board title and the motion
  preference are the cases. Each becomes one shared Atom, a `reads` entry in each island
  and a `set` where it is changed. The event names, decoders, subscriptions and
  `Observed…` messages go.
- **Per-user view state that several panels show.** A selected item that a list island
  and a detail island both display is the same shape.

## Where it does not

- **A component's own state.** The Model is simpler, is replayed by `Story` without a
  registry, and needs no service.
- **Złóż's graph.** Measured in the
  [per-node Atom spike](../spikes/per-node-atoms.md): the gain was available by
  memoising, and the package's contract is a pure reducer over one state.
- **Anything that came from the request.** The server's registry belongs to the process,
  or to the isolate on Workers, and outlives a request. A title read from the database
  must still arrive as a prop. The island that owns it writes the Atom when it changes.
- **State the server must render differently per user.** For the same reason, the
  server draws an Atom's starting value for everyone.

## Costs and cautions

- **A runtime module on both sides.** Teams has a client module only, for the inspector
  on a developer's machine. Reading an Atom means a server module too, and a client
  runtime in production, where today there is none.
- **An Atom resets when its last reader unmounts**, unless it is kept alive or given an
  idle time. A shared value that must survive an island unmounting needs
  `Atom.keepAlive`.
- **The first paint can disagree.** A reader hydrated after a write re-renders to the
  current value. That is the correct value, and it is still a change after first paint.
- **Experimental upstream.** Every export is marked experimental.

## Recommendation

1. Move the board title to a shared Atom, keeping the prop for its starting value. It is
   the smaller of the two, and both of its ends are components.
2. If that reads better and its tests are no harder, move the motion preference.
3. Leave everything else as it is.

Neither is started. The first needs Teams to register a server runtime module and to
wrap its islands with `defineIslands<AtomRegistry>()`.

## Limits of this review

- The islands were driven through the renderer's entries in a DOM test, not in a
  browser against Astro.
- Nothing in Teams was changed, so the size of the simplification is estimated from the
  code it would replace.
- Atoms holding asynchronous results were not looked at.
