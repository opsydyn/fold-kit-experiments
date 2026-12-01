# ADR 0135 — Share state between islands with Atoms

Accepted on 2026-11-30 for the Astro apps, on Effect UI snapshot `6679263`. Teams' board
title was the first use, on 1 December. Review when `UiAtom` leaves experimental
upstream, or when a second kind of shared state turns up that this does not fit.

## Context

An Effect UI component owns its Model, and components share state by having a parent
own it. An Astro page breaks that: each island is a separate root, with nothing above
it that is a component. Two islands on one page had no way to share state except
through the DOM.

Teams does this twice on its board page:

| Signal            | Between                             | How                                                   |
| ----------------- | ----------------------------------- | ----------------------------------------------------- |
| Board title       | The shell's settings and the canvas | A `CustomEvent` on `window`, decoded with a Schema    |
| Motion preference | The appearance menu and the canvas  | A `CustomEvent` on `document`, read in a subscription |

Each takes an event name, a publisher, a subscription, a decoder and a message for the
result, on both sides. An event has no current value, so an island that hydrates after
one was sent never sees it, and each island is also given the starting value as a prop.

Effect UI now shares Effect's Atoms with components. `UiAtom.share(atom, { name,
schema })` gives something a component lists in `reads`; it re-renders when the Atom
changes and writes it with a Command. A reader takes the value from the `AtomRegistry`
in its services, so it needs no owner above it. The renderer already runs every island
on a page in one client runtime ([ADR 0131](0131-give-astro-effect-ui-islands-a-runtime-module.md)).

## Decision

1. **State has three homes, tried in this order.** A component's own state is its
   Model. State that components under one parent share is owned by that parent. State
   that two islands share, with no component above both, is an Atom.
2. **An Atom is for a value that changes in the browser.** Whatever came from the
   request still arrives as a prop, on every island that draws it. The island that
   changes the value writes the Atom.
3. **The registry comes from the app's runtime modules.** An app that reads an Atom
   names the service once with `defineIslands<AtomRegistry.AtomRegistry>()`, wraps its
   islands with that `astroComponent`, and gives `AtomRegistry.layer` in both its
   server and its client runtime module. The renderer needs no change.
4. **A shared Atom is declared once, beside what it describes.** One module exports the
   Atom's `UiAtom.share` key, with a `name` that reads as the owner in the log and a
   `schema` for its value. Islands import the key; none imports the Atom to read it
   directly.
5. **A shared Atom is kept alive.** It is made with `Atom.keepAlive`, since an Atom
   otherwise resets when its last reader unmounts, and an island unmounting must not
   reset what another will read.
6. **Writes go through `update`.** A component writes with `Key.set(value)` as a
   Command it runs from `update`, never from a view or a subscription's body.
7. **Not for a package's own state.** `@opsydyn/foldkit-zloz` stays a pure reducer over
   one editor state. Its consumers may put what they share around it in an Atom; the
   graph is not one.

## Evidence

[`packages/astro-effect-ui/test/atoms.test.ts`](https://github.com/opsydyn/fold-kit-experiments/blob/main/packages/astro-effect-ui/test/atoms.test.ts)
drives islands through the renderer's server and client entries, with
`AtomRegistry.layer` as each side's runtime layer:

| Case                                     | Result                                   |
| ---------------------------------------- | ---------------------------------------- |
| Two islands, a press in each             | Each shows the other's write             |
| A third island hydrated after two writes | Shows 2, where its server markup said 0  |
| A reader on a server with no registry    | Logged, and left for the browser to draw |

The [review](../assessments/2026-11-30-uiatom-integration.md) has the reading of
upstream's API and tests. The [per-node spike](../spikes/per-node-atoms.md) is the
measurement behind the seventh decision.

## First use

Teams' board title moved on 1 December. What it showed:

- **A reader is told of a change through `onChange`.** Both islands keep the title in
  their Model, because their updates compare revisions. Each lists the shared title in
  `reads` with an `onChange` that sends the message its DOM subscription used to send,
  so neither update changed.
- **The write sits in the component, beside `$`.** An island shares a title once its own
  is ahead of the shared one. The commands that used to dispatch an event as a side
  effect now only return what they learned.
- **The Atom starts empty and is filled in the browser.** Each island shares the title
  from its props on its first update, so the other has it whichever hydrates first.
- **What went:** the event name, the publisher, the decoder and a subscription in each
  island. The canvas's presence reply now carries a peer's rename in its message.

The motion preference followed the same day, between the appearance menu and the
canvas. It added one thing: the canvas needs the system's setting as well as the
preference, and reading that is an effect. So `onChange` sends a message, and the
update answers it with a Command that reads the media query. The mapper stays pure.

Both of the board page's DOM events are now gone. The canvas still reads the menu's
`data-motion-preference` attribute when an animation starts, which is a read of another
island's markup and not a signal between them.

## Consequences

- The board title and the motion preference can each become one key, a `reads` entry in
  two islands and a `set`. The event names, decoders, subscriptions and `Observed…`
  messages go.
- An island that hydrates late shows the current value. Its first paint is still the
  server's, so the value can change once after hydration.
- An app that reads an Atom has a client runtime in production, and a server runtime
  module, where Teams today has a client module for development only.
- A component that reads an Atom cannot be replayed from its messages alone. A `Story`
  or `Scene` gives it the value with `.shared(Key, value)`.
- The inspector shows a write as `Name.set`, with its value, under the owner's name.

## Not covered

- **Per-user state on the server.** The server's registry belongs to the process, or to
  the isolate on Workers, and outlives a request. An Atom there is the same for every
  visitor, which is why the second decision keeps request data in props.
- **Atoms that hold asynchronous results.** Not looked at. Queries remain the way to
  load data.
- **State across pages.** A registry lives as long as the page. A value that must
  survive navigation is stored, not shared.

## Options considered

- **Keep the DOM events.** They work, and they are five pieces a side for each signal,
  with no current value and nothing in the message log.
- **One root component for the page.** It would own the state as a parent does, and
  would make the page one island: every part hydrates together, and Astro no longer
  decides when each does.
- **A statechart.** It says which states something may be in and which moves between
  them are allowed. That is a different question from where a shared value lives, and a
  title has no states. Whether a machine should model the Teams board's own workflows
  is open, and gets an ADR of its own if it is taken up.
- **A store outside Effect.** It would not be in the message log or the inspector, and
  would be a second way to hold state beside the Model and the registry.
