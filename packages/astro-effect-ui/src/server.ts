import type { AstroComponentMetadata, NamedSSRLoadedRendererValue } from 'astro';
import { Effect, ManagedRuntime } from 'effect';
import { Component } from 'effect/ui';
import { HtmlServer } from 'effect/ui/html';

import { asIslandComponent, IslandRendererError, type IslandProps } from './component';
import type { AnyServerRuntime } from './runtime';
import { deferredUnderSlots, fillMarkup, slotsOf, withSlots } from './slots';

type RenderContext = Readonly<{
  result?: Readonly<{
    createAstro?: (props: IslandProps, slots: null) => Readonly<{ isPrerendered: boolean }>;
  }>;
}>;

type Page = NonNullable<RenderContext['result']>;

/** How many roots of each name every page has rendered so far. */
const roots = new WeakMap<Page, Map<string, number>>();

/**
 * The key of a page's next root with this name: none for the first, then 2, 3 and so on.
 * Effect UI derives element ids from a root's name and key, so copies of a component would
 * otherwise share them. Hydration reads the key back from the state.
 */
function nextKey(page: Page | undefined, name: string): string | undefined {
  if (page === undefined) return undefined;
  const counts = roots.get(page) ?? new Map<string, number>();
  const count = (counts.get(name) ?? 0) + 1;
  roots.set(page, counts.set(name, count));
  return count === 1 ? undefined : String(count);
}

/** The server renderer, with every render run in the app's runtime when it has one. */
export function makeServerRenderer(runtime: AnyServerRuntime = {}) {
  // The app's layer is built on the first render and kept for the life of the process.
  const run =
    runtime.layer === undefined ? Effect.runPromise : ManagedRuntime.make(runtime.layer).runPromise;

  return {
    name: 'astro-effect-ui',
    // Astro then strips only `astro-static-slot`, and leaves the `astro-slot` elements of
    // islands nested in a slot alone. This renderer writes static slots with no wrapper.
    supportsAstroStaticSlot: true,
    check: async (component) => Component.isComponent(component),
    async renderToStaticMarkup(
      this: RenderContext | void,
      component: Component.Any,
      props: IslandProps,
      slots: Record<string, string>,
      metadata?: AstroComponentMetadata,
    ) {
      const definition = asIslandComponent(component);
      const name = component.definition.name;
      const isPrerendered = this?.result?.createAstro?.({}, null)?.isPrerendered ?? false;
      const hydrate = Boolean(metadata?.hydrate);
      const filled = slotsOf(component, slots);
      const root = filled === undefined ? definition : withSlots(component, props, filled);
      const render = HtmlServer.renderToHtml(root, filled === undefined ? props : {}, {
        static: isPrerendered,
        budget: runtime.budget,
        key: nextKey(this?.result, root.definition.name),
      });
      const traced = render.pipe(
        Effect.withSpan('astro-effect-ui.render', { attributes: { component: name } }),
      );
      const rendered = await run(traced);
      const html =
        filled === undefined ? rendered.html : fillMarkup(rendered.html, filled, hydrate);
      if (!hydrate) {
        // The component is absent when it failed or was deferred to the browser. A child
        // that failed leaves its fallback in the markup instead. With no client directive
        // nothing will ever render either, so the page would carry a hole.
        const absent =
          filled === undefined
            ? rendered.model === undefined
            : deferredUnderSlots(rendered.state['~deferred']);
        const failed = rendered.failures.map(({ path }) => path);
        if (absent || failed.length > 0) {
          const what = absent
            ? 'rendered nothing on the server'
            : `failed on the server at ${failed.join(', ')}`;
          const message = `${metadata?.displayName ?? name} ${what} and has no client directive.`;
          // A build stops rather than publish the hole; a request is still answered.
          if (isPrerendered) throw new IslandRendererError({ message });
          const logged = Effect.logError(`[astro-effect-ui] ${message}`);
          await run(logged);
        }
        return { html };
      }
      const state = HtmlServer.serializeState(rendered.state);
      return {
        html: `<div data-effect-ui-root>${html}</div><script type="application/json" data-effect-ui-state>${state}</script>`,
      };
    },
  } satisfies NamedSSRLoadedRendererValue;
}

export default makeServerRenderer();
