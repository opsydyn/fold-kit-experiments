import type { AstroComponentMetadata, NamedSSRLoadedRendererValue } from 'astro';
import { Effect, Hash, Layer, ManagedRuntime, Result, Schema, SchemaIssue } from 'effect';
import { Component } from 'effect/ui';
import { HtmlServer } from 'effect/ui/html';

import { asIslandComponent, IslandRendererError, type IslandProps } from './component';
import type { AnyServerRuntime } from './runtime';
import { deferredUnderSlots, fillMarkup, slotsOf, withSlots } from './slots';

type RenderContext = Readonly<{
  result?: Readonly<{
    pathname?: string;
    request?: Request;
    createAstro?: (props: IslandProps, slots: null) => Readonly<{ isPrerendered: boolean }>;
  }>;
}>;

type Page = NonNullable<RenderContext['result']>;

/** What a page's keys start with, and how many roots of each name it has rendered so far. */
type Keys = Readonly<{ prefix: string; counts: Map<string, number> }>;
const pages = new WeakMap<Page, Keys>();

const isPrerendering = (page: Page | undefined) =>
  page?.createAstro?.({}, null)?.isPrerendered ?? false;

/**
 * A prerendered page is known by its path, which keeps builds reproducible. A page rendered
 * for a request can differ each time, so its prefix is random, except in development: hot
 * reload finds the state it saved by the key. Outside Vite there is no `import.meta.env`.
 */
function keysOf(page: Page): Keys {
  const number =
    isPrerendering(page) || Boolean(import.meta.env?.DEV)
      ? Hash.string(page.pathname ?? '') >>> 0
      : crypto.getRandomValues(new Uint32Array(1))[0]!;
  // Always seven characters, so the number that follows can't be read as part of it.
  return { prefix: number.toString(36).padStart(7, '0'), counts: new Map() };
}

/**
 * The key of a page's next root with this name. Effect UI derives element ids from a root's
 * name and key, so copies of a component would otherwise share them. The key also says which
 * page it is from, because an island kept by `transition:persist` takes its ids along to the
 * next page. Hydration reads the key back from the state.
 */
function nextKey(page: Page, name: string): string {
  const keys = pages.get(page) ?? keysOf(page);
  pages.set(page, keys);
  const count = (keys.counts.get(name) ?? 0) + 1;
  keys.counts.set(name, count);
  return keys.prefix + count;
}

/** The server renderer, with every render run in the app's runtime when it has one. */
export function makeServerRenderer(runtime: AnyServerRuntime = {}) {
  const layer = runtime.layer;
  let current: ManagedRuntime.ManagedRuntime<never, unknown> | undefined;
  let starting: Promise<typeof current> | undefined;
  const acquire = async () => {
    if (!layer) return;
    const next = ManagedRuntime.make(
      Layer.effectContext(
        Layer.build(layer).pipe(Effect.timeout(runtime.startupBudget ?? runtime.budget ?? 500)),
      ),
    );
    current = next;
    return next.context().then(
      () => next,
      async () => {
        await next.dispose();
        if (current === next) {
          current = undefined;
          starting = undefined;
        }
        const message = '[astro-effect-ui] Server runtime startup failed or timed out.';
        await Effect.logError(message).pipe(Effect.runPromise);
        throw new IslandRendererError({ message });
      },
    );
  };
  const dispose = async () => {
    const active = current;
    current = undefined;
    starting = undefined;
    await active?.dispose();
  };

  const renderer = {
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
      // Astro hands us the public, already decoded side of the schema.
      const checked = Schema.decodeUnknownResult(Schema.toType(component.definition.props))(props);
      if (Result.isFailure(checked)) {
        const field =
          SchemaIssue.makeFormatterStandardSchemaV1()(checked.failure.issue).issues[0]?.path?.join(
            '.',
          ) || 'props';
        throw new IslandRendererError({ message: `Invalid props for ${name} at ${field}.` });
      }
      const isPrerendered = isPrerendering(this?.result);
      const hydrate = Boolean(metadata?.hydrate);
      const filled = slotsOf(component, slots);
      const root = filled === undefined ? definition : withSlots(component, filled);
      const key = this?.result && nextKey(this.result, root.definition.name);
      const render = HtmlServer.renderToHtml(root, props, {
        static: isPrerendered,
        budget: runtime.budget,
        key,
      });
      const traced = render.pipe(
        Effect.withSpan('astro-effect-ui.render', { attributes: { component: name } }),
      );
      const signal = this?.result?.request?.signal;
      // Requests can stop waiting independently. Only the shared deadline ends acquisition.
      const waitForStartup = Effect.promise(() => (starting ??= acquire()));
      const managed = layer ? await Effect.runPromise(waitForStartup, { signal }) : undefined;
      const run = managed?.runPromise ?? Effect.runPromise;
      const rendered = await run(traced, { signal });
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
        // The key means nothing to a reader, so the paths leave it out.
        const failed = rendered.failures.map(({ path }) => path.replace(`[${key}]`, ''));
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
  return Object.assign(renderer, { dispose });
}

export default makeServerRenderer();
