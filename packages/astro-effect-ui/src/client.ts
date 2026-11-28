import type { Component, Renderer } from '@effect/ui';
import { BrowserHost, type Html, HtmlHydrate } from '@effect/ui/html';
import { Cause, Effect, Exit, Scope } from 'effect';

import { asIslandComponent, IslandRendererError, type IslandProps } from './component';

/**
 * Dispatched on an island whose component failed. Its detail holds the `error` and the
 * `phase`: `activate` when the island never came alive, `run` when it failed later.
 */
const ERROR_EVENT = 'effect-ui:error';

type IslandFailure = Readonly<{ error: unknown; phase: 'activate' | 'run' }>;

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

const entries = new WeakMap<HTMLElement, Entry>();

function report(island: HTMLElement, detail: IslandFailure): void {
  island.setAttribute('data-effect-ui-failed', '');
  const view = island.ownerDocument.defaultView;
  if (view === null) return;
  island.dispatchEvent(
    new view.CustomEvent(ERROR_EVENT, { bubbles: true, composed: true, detail }),
  );
}

/**
 * Starts the component in the island. `fresh` builds it from its props, as `client:only`
 * does and as a kept island does when its props change; otherwise the server's markup
 * is adopted.
 */
const activate = (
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
  let failure: Cause.Cause<unknown> | undefined;

  const dispose = () => {
    closing ??= Promise.resolve().then(() => {
      controller.abort();
      return Effect.runPromise(Scope.close(scope, Exit.void));
    });
    return closing;
  };
  const fail = async (detail: IslandFailure) => {
    await dispose().catch((cause) => console.error('Could not dispose Effect UI island.', cause));
    restore();
    report(island, detail);
  };
  const failed = (cause: Cause.Cause<unknown>) =>
    new IslandRendererError({
      message: `The ${component.definition.name} island failed.`,
      cause: Cause.squash(cause),
    });

  const options: BrowserHost.MountOptions<Html.Elements> = {
    head: false,
    // Effect UI shows this in the root's place once the root has failed. It is only a
    // placeholder: the island is closed and restored as soon as the failure is seen.
    fallback: (result, h) => {
      if (failure === undefined) {
        const cause = result.cause;
        failure = cause;
        if (live) queueMicrotask(() => void fail({ error: failed(cause), phase: 'run' }));
      }
      return h.span.attr('hidden', '');
    },
  };

  const start = Effect.gen(function* () {
    if (Object.keys(slots).length > 0) {
      return yield* new IslandRendererError({
        message: 'Astro Effect UI slots are unsupported.',
      });
    }
    const definition = asIslandComponent(component);
    const root = island.querySelector(':scope > [data-effect-ui-root]');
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
      yield* BrowserHost.mountEffect(definition, props, container, options);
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
        definition,
        props,
        root,
        hydrationState,
        options,
      );
      yield* hydrated.adopted;
    }
    if (failure !== undefined) return yield* failed(failure);
    live = true;
  });

  const ready = Effect.runPromise(start.pipe(Scope.provide(scope)), {
    signal: controller.signal,
  }).catch(async (error) => {
    if (controller.signal.aborted) return;
    await fail({ error, phase: 'activate' });
    throw error;
  });
  return { ready, dispose };
};

export default function renderer(island: HTMLElement) {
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
      run = Promise.resolve(activate(island, component, props, slots, client === 'only'));
      const onUnmount = () => {
        const last = entries.get(island);
        entries.delete(island);
        void last?.run
          .then((started) => started.dispose())
          .catch((error) => console.error('Could not dispose Effect UI island.', error));
      };
      island.addEventListener('astro:unmount', onUnmount, { once: true });
    } else {
      // An island kept across a navigation was given new props. A root's props are
      // fixed once it starts, so the component is rebuilt and its Model starts over.
      run = current.run.then(async (last) => {
        await last.ready.catch(() => undefined);
        await last.dispose();
        island.removeAttribute('data-effect-ui-failed');
        return activate(island, component, props, slots, true);
      });
    }
    const entry: Entry = { props: requested, run, ready: run.then((started) => started.ready) };
    entries.set(island, entry);
    return entry.ready;
  };
}
