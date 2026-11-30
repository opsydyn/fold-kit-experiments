# ADR 0132 — Fill Effect UI slots from Astro

Accepted on 2026-11-28 for `@opsydyn/astro-effect-ui`. The apps consume the renderer
from npm, so this reaches them when it is next published.

## Context

The renderer rejected any island that was given children. An Effect UI component can
declare slots, but only a parent component can fill them, with content written in its
own view, and a root has no parent. Astro's slots are something else again: HTML it has
already rendered, which may contain other islands. Effect UI has no node for markup it
did not build, and hydration removes any child of an element that the view does not
describe.

## Decision

1. **The component declares its slots, and Astro fills them.** `slots: ['default',
   'footer']` and `h.slots.footer` are Effect UI's own. Children of the island fill
   `default`, and `slot="footer"` fills `footer`.
2. **A generated parent stands in for the missing one.** When an island has slot
   content, the renderer mounts a root whose view is the component, with each slot
   filled by one empty `astro-slot` element. The props are closed over, so the parent
   has no Model of its own to serialise.
3. **The server puts the content in around Effect UI.** It renders with the elements
   empty and then, in one pass over markup that is still entirely Effect UI's, puts
   each slot's HTML into its element. `<astro-slot>` and `<astro-slot name="…">` are
   the exact openings Astro looks for to know a slot was rendered. A static component
   gets the content with no element, and the renderer declares
   `supportsAstroStaticSlot` so Astro leaves the slots of nested islands alone.
4. **Hydration hands the same nodes back.** Before adopting, the renderer keeps the
   child nodes of each slot element. Adoption empties the elements. In the same task,
   before the browser can paint, the nodes are appended again.
5. **A slot keeps its nodes for as long as the island lives.** When a view removes a
   slot and places it again, Effect UI builds a new element and the renderer moves the
   same nodes into it. Only a slot that was never filled is parsed from its HTML: under
   `client:only`, or after a kept island is rebuilt.
6. **An undeclared slot is an error** that names the component and the slots it does
   declare. Content that is only white space is ignored, and so is Astro's `fallback`
   for `client:only`, which is not a slot of the component.
7. **`client:interaction` arms an island once.** Moving slot content detaches and
   attaches the islands inside it, and Astro runs a directive again when its island is
   attached. The directive now ignores an island it is already waiting on, and one
   that has hydrated.

## Evidence

- The Astro 5, 6 and 7 compatibility builds render a card with a default and a named
  slot, a card with an island nested in its slot, and a static card, and check Astro
  found each slot.
- In Chromium on the Astro 7 build: after hydration the slot's paragraph, the footer
  and the nested island are the nodes the server sent; the slot was never empty at an
  animation frame; and the nested counter counts.
- Unit tests cover the node identity, removal and re-placement, `client:only`, the
  error, and a failing slotted component being restored with its slots.

## Consequences

- Astro content, and other frameworks' islands, can sit inside an Effect UI component.
- A slotted island has one more instance, the generated parent, in its paths and its
  state: `/AstroIsland/Card[]` where an unslotted one is `/Card`. An island with no
  slot content is unchanged.
- The component is a child of that parent, so its failure reaches the renderer through
  the child's fallback, and a static slotted component that rendered nothing is found
  through the paths the server deferred.
- An island nested in a slot is detached and attached once while its parent hydrates.
  Astro hydrates parents first, so it has not started by then; its directive runs
  again, which Astro's own directives tolerate and this package's now does.
- Slot content removed from the view stays in memory, with any island in it still
  running, until its parent island is unmounted.

## Options considered

- **Parsing the slot's HTML again after hydration.** It is what a view library with a
  raw-HTML node does, and it would discard the nodes of every nested island.
- **A shadow root, with native `<slot>` elements.** Nothing would move, but the
  component's styles would stop applying across the boundary.
- **Passing slot HTML as props.** It needs no parent, but the component would have no
  way to render it, and `h.slots` would not be the API.
