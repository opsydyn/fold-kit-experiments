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
      const render =
        filled === undefined
          ? HtmlServer.renderToHtml(definition, props, {
              static: isPrerendered,
              budget: runtime.budget,
            })
          : HtmlServer.renderToHtml(
              withSlots(component, props, filled),
              {},
              { static: isPrerendered, budget: runtime.budget },
            );
      const traced = render.pipe(
        Effect.withSpan('astro-effect-ui.render', { attributes: { component: name } }),
      );
      const rendered = await run(traced);
      const html =
        filled === undefined ? rendered.html : fillMarkup(rendered.html, filled, hydrate);
      // A slotted component is the wrapper's immediate child. Deeper failures
      // can leave a useful fallback and do not make the whole island eager.
      const absent =
        filled === undefined
          ? rendered.model === undefined
          : deferredUnderSlots(rendered.state['~deferred']);
      if (!hydrate) {
        // The component is absent when it failed or was deferred to the browser. A child
        // that failed leaves its fallback in the markup instead. With no client directive
        // nothing will ever render either, so the page would carry a hole.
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
      const deferred = absent ? ' data-effect-ui-deferred' : '';
      return {
        html: `<div data-effect-ui-root${deferred}>${html}</div><script type="application/json" data-effect-ui-state>${state}</script>`,
      };
    },
  } satisfies NamedSSRLoadedRendererValue;
}

export default makeServerRenderer();
