import { Component } from '@effect/ui';
import { HtmlServer } from '@effect/ui/html';
import type { AstroComponentMetadata, NamedSSRLoadedRendererValue } from 'astro';
import { Effect } from 'effect';

import { asIslandComponent, IslandRendererError, type IslandProps } from './component';

type RenderContext = Readonly<{
  result?: Readonly<{
    createAstro?: (props: IslandProps, slots: null) => Readonly<{ isPrerendered: boolean }>;
  }>;
}>;

export default {
  name: 'astro-effect-ui',
  check: async (component) => Component.isComponent(component),
  async renderToStaticMarkup(
    this: RenderContext | void,
    component: Component.Any,
    props: IslandProps,
    slots: Record<string, string>,
    metadata?: AstroComponentMetadata,
  ) {
    if (Object.keys(slots).length > 0)
      throw new IslandRendererError({ message: 'Astro Effect UI slots are unsupported.' });
    const isPrerendered = this?.result?.createAstro?.({}, null)?.isPrerendered ?? false;
    const rendered = await Effect.runPromise(
      HtmlServer.renderToHtml(asIslandComponent(component), props, { static: isPrerendered }),
    );
    if (!metadata?.hydrate) {
      // `model` is absent when the root failed or was deferred to the browser. With no
      // client directive nothing will ever render it, so the page would carry a hole.
      if (rendered.model === undefined) {
        const message = `${metadata?.displayName ?? component.definition.name} rendered nothing on the server and has no client directive.`;
        // A build stops rather than publish the hole; a request is still answered.
        if (isPrerendered) throw new IslandRendererError({ message });
        console.error(`[astro-effect-ui] ${message}`);
      }
      return { html: rendered.html };
    }
    const state = HtmlServer.serializeState(rendered.state);
    return {
      html: `<div data-effect-ui-root>${rendered.html}</div><script type="application/json" data-effect-ui-state>${state}</script>`,
    };
  },
} satisfies NamedSSRLoadedRendererValue;
