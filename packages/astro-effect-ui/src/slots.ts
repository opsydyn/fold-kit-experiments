import { Effect, Schema } from 'effect';
import { Component, Mount, type View } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { IslandRendererError, type IslandComponent, type IslandProps } from './component';
import type { IslandFallback } from './runtime';

/** Astro's slots for one island: each name and the HTML Astro rendered for it. */
export type Slots = Readonly<Record<string, string>>;

/** The element Astro reads an island's slots back from. The default slot has no name. */
const SLOT = 'astro-slot';
const DEFAULT = 'default';

const placeholder = /<astro-slot(?: name="([^"]*)")?><\/astro-slot>/g;

/**
 * The slots to fill: those with content that the component declares. A component that
 * declares none has no use for a parent, so the answer is `undefined`. One that does needs
 * `withSlots` even when all are empty: Effect UI lets no root place a slot. Content for a
 * slot it does not declare is an error, except Astro's `fallback`, which is not a slot of
 * the component.
 */
export function slotsOf(component: Component.Any, slots: Slots): Slots | undefined {
  const declared = component.definition.slots;
  const given = Object.entries(slots).filter(
    ([name, html]) => html.trim() !== '' && (declared.includes(name) || name !== 'fallback'),
  );
  const unknown = given.find(([name]) => !declared.includes(name));
  if (unknown !== undefined) {
    const names = declared.length === 0 ? 'none' : declared.join(', ');
    throw new IslandRendererError({
      message: `${component.definition.name} has no slot named "${unknown[0]}". It declares: ${names}.`,
    });
  }
  return declared.length === 0 ? undefined : Object.fromEntries(given);
}

/**
 * A component as a parent declares it. Effect UI types the call by the component's own
 * slot names, which are only known here as strings.
 */
type Initial = Readonly<{ _tag: 'Initial' }>;

type Declare = (
  h: Html.H<never>,
  options: Readonly<{
    props: IslandProps;
    slots: Readonly<Record<string, View.Content<never>>>;
    fallback: (result: Parameters<IslandFallback>[0] | Initial) => View.Content<never>;
  }>,
) => View.Child<never>;

type Options = Readonly<{
  /** Puts a slot's content into its element in the browser. The server leaves it empty. */
  fill?: (element: Element, name: string) => void;
  /** Shown if the component fails. It is a child here, so the root's fallback is not used. */
  fallback?: IslandFallback;
}>;

/**
 * A root that renders the component with Astro's slots in place. A root has no parent to
 * fill its slots, so this is that parent. Each slot is an empty `astro-slot` element:
 * Effect UI has no node for markup it did not build, so the content is put in around it,
 * by `fillMarkup` on the server and by `fill` in the browser.
 */
export function withSlots(
  component: Component.Any,
  slots: Slots,
  { fill, fallback }: Options = {},
): IslandComponent {
  const Fill = Mount.make('FillAstroSlot', { args: { name: Schema.String } }, (element, { name }) =>
    Effect.sync(() => {
      // SAFETY: the mount is issued on an `astro-slot` element, and runs in a browser.
      fill?.(element as Element, name);
      return Component.noop;
    }),
  );
  // SAFETY: every Effect UI component takes this call; `slotsOf` has checked the names.
  // oxlint-disable-next-line anti-slop/no-chained-type-assertions -- The call is typed by slot names known only at run time.
  const declare = component as unknown as Declare;
  const island = Html.component({
    name: 'AstroIsland',
    props: component.definition.props,
    model: Schema.Null,
    message: Schema.Never,
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) =>
      declare(h, {
        props: h.props,
        slots: Object.fromEntries(
          Object.keys(slots).map((name) => {
            const element = name === DEFAULT ? h.el(SLOT) : h.el(SLOT).attr('name', name);
            return [name, element.onMount(Fill({ name }))];
          }),
        ),
        fallback: (result) =>
          result._tag === 'Failure' && fallback !== undefined
            ? fallback(result, h)
            : h.span.attr('hidden', ''),
      }),
  });
  // SAFETY: the wrapper renders HTML and needs only what the component needs.
  return island as Component.Any & IslandComponent;
}

/**
 * Whether the component, rendered under `withSlots`, was left to the browser: the paths
 * the server deferred include a child of the wrapper itself.
 */
export function deferredUnderSlots(deferred: ReadonlyArray<string> | undefined): boolean {
  return (deferred ?? []).some((path) => path.split('/').length === 3);
}

/**
 * Puts each slot's HTML where the server left its empty element. An island that will
 * hydrate keeps the element, which is how Astro finds the slot again; a static one gets
 * the content alone. The render holds no markup but Effect UI's own, so one pass cannot
 * be misled by what a slot contains.
 */
export function fillMarkup(html: string, slots: Slots, hydrate: boolean): string {
  return html.replace(placeholder, (empty: string, name: string | undefined) => {
    const content = slots[name ?? DEFAULT];
    if (content === undefined) return empty;
    if (!hydrate) return content;
    return name === undefined
      ? `<${SLOT}>${content}</${SLOT}>`
      : `<${SLOT} name="${name}">${content}</${SLOT}>`;
  });
}

const slotElements = (island: Element): ReadonlyArray<Element> =>
  [...island.querySelectorAll(SLOT)].filter((slot) => slot.closest('astro-island') === island);

const nameOf = (slot: Element): string => slot.getAttribute('name') ?? DEFAULT;

/**
 * Keeps the nodes the server rendered into each slot. Hydration removes whatever a view
 * does not describe, and a slot's content is exactly that, so the same nodes are handed
 * back afterwards rather than parsed again.
 */
export function keepSlotNodes(island: Element): Map<string, ReadonlyArray<Node>> {
  return new Map(slotElements(island).map((slot) => [nameOf(slot), [...slot.childNodes]]));
}

/**
 * A `fill` for the browser. A slot's nodes are reused whenever they are free, so content
 * survives hydration, and survives its slot being taken out of the view and placed again:
 * an island nested in it keeps running. Only a slot never filled before is parsed.
 */
export function slotFiller(slots: Slots, kept: Map<string, ReadonlyArray<Node>>) {
  return (element: Element, name: string): void => {
    if (element.childNodes.length > 0) return;
    const nodes = kept.get(name);
    if (nodes !== undefined && nodes.every((node) => node.parentNode?.isConnected !== true)) {
      element.append(...nodes);
    } else {
      element.innerHTML = slots[name] ?? '';
      kept.set(name, [...element.childNodes]);
    }
  };
}

/** Fills every slot element of the island that is still empty. */
export function fillSlotElements(
  island: Element,
  fill: (element: Element, name: string) => void,
): void {
  for (const slot of slotElements(island)) fill(slot, nameOf(slot));
}
