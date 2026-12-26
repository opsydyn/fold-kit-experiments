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
  /**
   * The key of the next root built in the browser. The server's keys are plain numbers, so
   * an island never takes the element ids of another.
   */
  nextKey: () => string;
}>;

/** One start of an island's component. */
type Run = Readonly<{
  ready: Promise<void>;
  /** Closes the component's runtime; safe to call more than once. */
  dispose: () => Promise<void>;
}>;

type Entry = Readonly<{
  /** The island's `props` attribute when this run was asked for. */
  props: string | null;
  run: Promise<Run>;
  ready: Promise<void>;
}>;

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
  let live = false;
  let failure: IslandRendererError | undefined;

  const dispose = () => {
    closing ??= Promise.resolve().then(() => {
      controller.abort();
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
      filled === undefined ? definition : withSlots(component, props, filled, { fill, fallback });
    const given = filled === undefined ? props : {};
    if (fresh) {
      const before = [...island.childNodes];
      const container = root ?? island.ownerDocument.createElement('div');
      // A rebuilt island has no server state left to adopt.
      island.querySelector(':scope > script[data-effect-ui-state]')?.remove();
      if (root === null) {
        island.replaceChildren(container);
        restore = () => island.replaceChildren(...before);
      } else {
        container.replaceChildren();
      }
      const key = host.nextKey();
      yield* BrowserHost.mountEffect(target, given, container, { ...options, key });
    } else {
      const state = island.querySelector(':scope > script[data-effect-ui-state]')?.textContent;
      if (!root || !state) {
        return yield* new IslandRendererError({
          message: 'Missing Effect UI hydration markup or state.',
        });
      }
      const markup = root.innerHTML;
      restore = () => {
        root.innerHTML = markup;
      };
      // SAFETY: Only this renderer emits the adjacent state script using HtmlServer.serializeState.
      const hydrationState = JSON.parse(state) as Renderer.State;
      const hydrated = yield* HtmlHydrate.hydrateEffect(
        target,
        given,
        root,
        hydrationState,
        options,
      );
      // Before the browser can paint: adoption has just emptied the slot elements.
      if (fill !== undefined) fillSlotElements(island, fill);
      yield* hydrated.adopted;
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
  return { ready, dispose };
};

/** The client renderer, with every island run in the app's runtime when it has one. */
export function makeClientRenderer(runtime: AnyClientRuntime = {}) {
  const { onError } = runtime;
  // The app's layer is built when the first island starts and shared by the rest. An
  // island's effects need the HTML host, which Effect UI provides, and that layer's
  // services, which `astroComponent` has checked each component against.
  const run =
    runtime.layer === undefined ? Effect.runPromise : ManagedRuntime.make(runtime.layer).runPromise;
  let built = 0;
  const host: Host = {
    run,
    fallback: runtime.fallback,
    nextKey: () => `browser-${(built += 1)}`,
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
      // Astro calls again whenever the `props` attribute is written, changed or not.
      if (current !== undefined && current.props === requested) return current.ready;

      let run: Promise<Run>;
      if (current === undefined) {
        const first = activate(host, island, component, props, slots, client === 'only');
        run = Promise.resolve(first);
        const onUnmount = () => {
          const last = entries.get(island);
          entries.delete(island);
          void last?.run
            .then((started) => started.dispose())
            .catch((error) => console.error('Could not dispose Effect UI island.', error));
        };
        island.addEventListener('astro:unmount', onUnmount, { once: true });
      } else {
        // An island kept across a navigation was given new props. The component is rebuilt
        // and its Model starts over. Effect UI's root has `setProps`, which would keep the
        // Model, but an island with slots captures its props in the wrapper, so both paths
        // would need it. No island here is kept with changing props.
        run = current.run.then(async (last) => {
          await last.ready.catch(() => undefined);
          await last.dispose();
          island.removeAttribute('data-effect-ui-failed');
          return activate(host, island, component, props, slots, true);
        });
      }
      const entry: Entry = { props: requested, run, ready: run.then((started) => started.ready) };
      entries.set(island, entry);
      return entry.ready;
    };
  };
}

export default makeClientRenderer();
