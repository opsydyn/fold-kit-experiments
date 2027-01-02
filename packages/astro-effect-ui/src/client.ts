import { Cause, Effect, Exit, ManagedRuntime, Scope } from 'effect';
import type { Component, Renderer } from 'effect/ui';
import { BrowserHost, type Html, HtmlHydrate } from 'effect/ui/html';

import { asIslandComponent, IslandRendererError, type IslandProps } from './component';
import type { AnyClientRuntime, ClientRuntime, IslandFailure, IslandFallback } from './runtime';
import { fillSlotElements, keepSlotNodes, slotFiller, slotsOf, withSlots } from './slots';

/**
 * Dispatched on an island whose component failed. Its detail holds the `error` and the
 * `phase`: `activate` when the island never came alive, `run` when it failed later.
 */
const ERROR_EVENT = 'effect-ui:error';

/** What the islands of a page share: where their effects run, and what failure shows. */
type Host = Readonly<{
  run: typeof Effect.runPromise;
  fallback: IslandFallback | undefined;
  /** Runs the app's hook, when it has one. */
  notify: ((failure: IslandFailure) => Promise<void>) | undefined;
}>;

/** How many roots of each name were built here. It lives on through client-side navigation. */
const built: Record<string, number> = {};

/** One start of an island's component. */
type Run = Readonly<{
  ready: Promise<void>;
  update: (props: IslandProps) => boolean;
  /** Closes the component's runtime; safe to call more than once. */
  dispose: () => Promise<void>;
}>;

type Entry = {
  component: Component.Any;
  props: string | null;
  active: Run;
  ready: Promise<void>;
};

/**
 * Starts the component in the island. `fresh` builds it from its props, as `client:only`
 * does and as a kept island does when its props change; otherwise the server's markup
 * is adopted.
 */
const activate = (
  host: Host,
  island: HTMLElement,
  component: Component.Any,
  props: IslandProps,
  slots: Record<string, string>,
  fresh: boolean,
): Run => {
  const scope = Scope.makeUnsafe();
  const controller = new AbortController();
  let closing: Promise<void> | undefined;
  // Puts back what the island showed before it started. Effect UI empties the
  // container of a root that fails.
  let restore = () => {};
  let mounted: { setProps: (props: IslandProps) => void } | undefined;
  let live = false;
  let failure: IslandRendererError | undefined;

  const dispose = () => {
    controller.abort();
    closing ??= Promise.resolve().then(() => {
      return Effect.runPromise(Scope.close(scope, Exit.void));
    });
    return closing;
  };
  const report = (detail: IslandFailure) => {
    island.setAttribute('data-effect-ui-failed', '');
    const view = island.ownerDocument.defaultView;
    if (view !== null) {
      island.dispatchEvent(
        new view.CustomEvent(ERROR_EVENT, { bubbles: true, composed: true, detail }),
      );
    }
    return host.notify?.(detail);
  };
  const fail = async (detail: IslandFailure) => {
    // A configured fallback is Effect UI's to show, in the failed component's place, so
    // the runtime stays. Otherwise it is closed and the island's earlier markup put back.
    if (failure === undefined || host.fallback === undefined) {
      await dispose().catch((cause) => console.error('Could not dispose Effect UI island.', cause));
      restore();
    }
    await Promise.resolve(report(detail)).catch((cause) =>
      console.error('Could not report the Effect UI island failure.', cause),
    );
  };
  /** The component failed: Effect UI calls this through the fallback it is given. */
  const componentFailed = (cause: Cause.Cause<unknown>) => {
    if (failure !== undefined) return;
    const error = new IslandRendererError({
      message: `The ${component.definition.name} island failed.`,
      cause: Cause.squash(cause),
    });
    failure = error;
    if (live) queueMicrotask(() => void fail({ error, phase: 'run' }));
  };
  const fallback: IslandFallback = (result, h) => {
    componentFailed(result.cause);
    // With no configured view this is only a placeholder: the island is closed and
    // restored as soon as the failure has been seen.
    return host.fallback === undefined ? h.span.attr('hidden', '') : host.fallback(result, h);
  };
  const options: BrowserHost.MountOptions<Html.Elements> = { head: false, fallback };

  const start = Effect.gen(function* () {
    const definition = asIslandComponent(component);
    const filled = slotsOf(component, slots);
    const root = island.querySelector(':scope > [data-effect-ui-root]');
    // Slot content the server rendered is kept as nodes, so hydration can hand it back.
    const fill =
      filled === undefined
        ? undefined
        : slotFiller(filled, fresh ? new Map() : keepSlotNodes(island));
    const target =
      filled === undefined ? definition : withSlots(component, filled, { fill, fallback });

    if (fresh) {
      const before = [...island.childNodes];
      const container = root ?? island.ownerDocument.createElement('div');
      // A rebuilt island has no server state left to adopt.
      island.querySelector(':scope > script[data-effect-ui-state]')?.remove();
      if (root === null) island.replaceChildren(container);
      else container.replaceChildren();
      if (
        root === null &&
        before.some(
          (node) => node.nodeType === 1 || (node.nodeType === 3 && node.textContent?.trim()),
        )
      ) {
        restore = () => island.replaceChildren(...before);
      } else {
        restore = () => {
          const alert = island.ownerDocument.createElement('p');
          alert.setAttribute('role', 'alert');
          alert.textContent = 'This part could not load.';
          container.replaceChildren(alert);
        };
      }
      // Keeps the element ids of repeats apart. The first needs no key: on a page, every
      // root from the server has one, and it is longer than any count.
      const { name } = target.definition;
      const key = built[name]?.toString();
      built[name] = (built[name] ?? 0) + 1;
      mounted = yield* BrowserHost.mountEffect(target, props, container, { ...options, key });
    } else {
      const state = island.querySelector(':scope > script[data-effect-ui-state]')?.textContent;
      if (!root || !state) {
        return yield* new IslandRendererError({
          message: 'Missing Effect UI hydration markup or state.',
        });
      }
      // Retain native text edits without serializing live values into HTML.
      // Snapshot the original nodes only. Password and file inputs never participate.
      const fields = () =>
        root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
          'textarea,input:not([type]),input[type=text],input[type=email],input[type=search],input[type=tel],input[type=url]',
        );
      const markup = root.innerHTML;
      // Avoid traversing SVG-heavy islands that have no native fields.
      const originals = /<(?:input|textarea)\b/.test(markup) ? fields() : undefined;
      restore = () => {
        root.innerHTML = markup;
        if (originals?.length)
          fields().forEach((field, index) => {
            const original = originals[index];
            if (original && original.type === field.type && original.name === field.name)
              field.value = original.value;
          });
      };
      // SAFETY: Only this renderer emits the adjacent state script using HtmlServer.serializeState.
      const hydrationState = JSON.parse(state) as Renderer.State;
      const hydrated = yield* HtmlHydrate.hydrateEffect(
        target,
        props,
        root,
        hydrationState,
        options,
      );
      // Before the browser can paint: adoption has just emptied the slot elements.
      if (fill !== undefined) fillSlotElements(island, fill);
      yield* hydrated.adopted;
      mounted = hydrated;
    }
    if (fill !== undefined) fillSlotElements(island, fill);
    if (failure !== undefined) return yield* failure;
    live = true;
  });

  const traced = start.pipe(
    Scope.provide(scope),
    Effect.withSpan('astro-effect-ui.activate', {
      attributes: { component: component.definition?.name ?? 'unknown' },
    }),
  );
  const ready = host.run(traced, { signal: controller.signal }).catch(async (error) => {
    if (controller.signal.aborted) return;
    await fail({ error, phase: 'activate' });
    throw error;
  });
  return {
    ready,
    dispose,
    update(next) {
      if (!live || !mounted || failure || closing) return false;
      mounted.setProps(next);
      return true;
    },
  };
};

/** The client renderer, with every island run in the app's runtime when it has one. */
export function makeClientRenderer(runtime: AnyClientRuntime = {}) {
  const { onError } = runtime;
  // The app's layer is built when the first island starts and shared by the rest. An
  // island's effects need the HTML host, which Effect UI provides, and that layer's
  // services, which `astroComponent` has checked each component against.
  const run =
    runtime.layer === undefined ? Effect.runPromise : ManagedRuntime.make(runtime.layer).runPromise;
  const host: Host = {
    run,
    fallback: runtime.fallback,
    notify:
      onError === undefined
        ? undefined
        : // SAFETY: the hook was typed against the services the layer provides.
          (failure) => run(onError(failure) as ReturnType<NonNullable<ClientRuntime['onError']>>),
  };
  const entries = new WeakMap<HTMLElement, Entry>();

  return function renderer(island: HTMLElement) {
    return (
      component: Component.Any,
      props: IslandProps,
      slots: Record<string, string>,
      { client }: { client: string },
    ): Promise<void> => {
      const requested = island.getAttribute('props');
      const current = entries.get(island);
      if (current === undefined) {
        const active = activate(host, island, component, props, slots, client === 'only');
        const entry = { component, props: requested, active, ready: active.ready };
        entries.set(island, entry);
        island.addEventListener(
          'astro:unmount',
          () => {
            entries.delete(island);
            void entry.active
              .dispose()
              .catch((error) => console.error('Could not dispose Effect UI island.', error));
          },
          { once: true },
        );
        return entry.ready;
      }
      const same = current.component === component;
      if (same && current.props === requested) return current.ready;
      current.props = requested;
      current.component = component;
      if (same && runtime.propsChange !== 'reset' && current.active.update(props)) {
        return current.ready;
      }
      // Interrupt startup now. Only the last request may mount once teardown finishes.
      const ready: Promise<void> = current.active.dispose().then(() => {
        if (entries.get(island) !== current || current.ready !== ready) return;
        island.removeAttribute('data-effect-ui-failed');
        current.active = activate(host, island, component, props, slots, true);
        return current.active.ready;
      });
      current.ready = ready;
      return ready;
    };
  };
}

export default makeClientRenderer();
