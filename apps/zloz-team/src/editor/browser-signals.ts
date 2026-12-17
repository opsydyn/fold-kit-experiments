import { Effect, Queue, Stream } from 'effect';

import { motionQuery, prefersReducedMotion } from '../appearance/preferences';
import * as Ddd from './ddd';

export function boardWidths() {
  return Stream.callback<boolean>((queue) => {
    const watch = Effect.sync(() => {
      const media = window.matchMedia('(max-width: 1080px)');
      const changed = () => Queue.offerUnsafe(queue, media.matches);
      media.addEventListener('change', changed);
      changed();
      return () => media.removeEventListener('change', changed);
    });
    return Effect.acquireRelease(watch, Effect.sync);
  });
}

/** The system's reduced-motion setting, as it stands and as it changes. */
export function historyMotion() {
  return Stream.callback<boolean>((queue) => {
    const watch = Effect.sync(() => {
      const media = window.matchMedia(motionQuery);
      const changed = () => Queue.offerUnsafe(queue, prefersReducedMotion());
      media.addEventListener('change', changed);
      changed();
      return () => media.removeEventListener('change', changed);
    });
    return Effect.acquireRelease(watch, Effect.sync);
  });
}

export function historyVisibility() {
  return Stream.callback<boolean>((queue) => {
    const watch = Effect.sync(() => {
      const page = document;
      const changed = () => Queue.offerUnsafe(queue, page.visibilityState === 'visible');
      page.addEventListener('visibilitychange', changed);
      changed();
      return () => page.removeEventListener('visibilitychange', changed);
    });
    return Effect.acquireRelease(watch, Effect.sync);
  });
}

/**
 * Keep the 3s recovery clock independent of presence. Undefined means recovery
 * only, null is a heartbeat without a cursor. Keep raw movement local to this
 * subscription so pointer motion doesn't render the board.
 */
export function surfacePointerTicks(surfaceId: string) {
  return Stream.callback<{ readonly x: number; readonly y: number } | null | undefined>((queue) => {
    const watch = Effect.sync(() => {
      const page = document;
      const scope = new AbortController();
      const options = { passive: true, capture: true, signal: scope.signal };
      let last: { readonly x: number; readonly y: number } | null = null;
      let activeAt = performance.now();
      let ticks = 0;
      const activity = () => {
        activeAt = performance.now();
      };
      const moved = (event: PointerEvent) => {
        const surface = page.getElementById(surfaceId);
        if (surface && event.target instanceof Node && surface.contains(event.target)) {
          activity();
          last = { x: event.clientX, y: event.clientY };
        }
      };
      const sample = () => {
        const now = performance.now();
        // Three ticks leave 6s of margin before peers expire at 15s.
        ticks++;
        if (page.visibilityState !== 'visible' || (now - activeAt >= 15000 && ticks < 3))
          return Queue.offerUnsafe(queue, undefined);
        ticks = 0;
        const surface = page.getElementById(surfaceId);
        if (!surface || last === null) return Queue.offerUnsafe(queue, null);
        const rect = surface.getBoundingClientRect();
        return Queue.offerUnsafe(queue, { x: last.x - rect.left, y: last.y - rect.top });
      };
      page.addEventListener('pointermove', moved, options);
      for (const name of ['keydown', 'pointerdown', 'wheel'])
        page.addEventListener(name, activity, options);
      let timer = setInterval(sample, 3000);
      page.addEventListener(
        'visibilitychange',
        () => {
          last = null;
          if (page.visibilityState !== 'visible') return;
          activity();
          clearInterval(timer);
          timer = setInterval(sample, 3000);
          sample();
        },
        options,
      );
      sample();
      return () => {
        clearInterval(timer);
        scope.abort();
      };
    });
    return Effect.acquireRelease(watch, Effect.sync);
  });
}

// A compact rail can disappear while it has focus, leaving focus on body.
// Capture the chord before Firefox activates the focused link or menu button.
export function domainShortcuts() {
  return Stream.callback<Ddd.Action>((queue) => {
    const watch = Effect.sync(() => {
      const page = document;
      // The shortcut may arrive in the same input burst as the first letters.
      // Capture only on the original trigger until the name input takes focus.
      // Draft text stays in the reducer, never in a second browser buffer.
      const scope = new AbortController();
      const captureUntilFocus = (trigger: HTMLElement) => {
        const gap = new AbortController();
        const signal = AbortSignal.any([scope.signal, gap.signal, AbortSignal.timeout(500)]);
        const stop = () => gap.abort();
        page.addEventListener('focusin', stop, { signal, capture: true });
        page.addEventListener('pointerdown', stop, { signal, capture: true });
        window.addEventListener('blur', stop, { signal });
        page.addEventListener(
          'keydown',
          (event) => {
            if (event.key === 'Shift') return;
            if (
              event.target !== trigger ||
              event.defaultPrevented ||
              event.ctrlKey ||
              event.metaKey ||
              event.altKey ||
              event.isComposing ||
              event.key.length !== 1
            ) {
              stop();
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            Queue.offerUnsafe(queue, Ddd.Action.TypedBeforeNameFocus({ character: event.key }));
          },
          { signal, capture: true },
        );
      };
      const shortcut = (event: KeyboardEvent) => {
        if (
          event.key !== 'Enter' ||
          !event.shiftKey ||
          event.altKey ||
          !(event.ctrlKey || event.metaKey) ||
          event.defaultPrevented ||
          event.isComposing
        )
          return;
        const target = event.target;
        if (
          !(target instanceof HTMLElement) ||
          target.isContentEditable ||
          target.closest('input,textarea,select,[role="textbox"],dialog,[popover]')
        )
          return;
        const board = page.querySelector('.shared-editor[data-canvas-emphasis="ddd"]');
        if (
          !board ||
          (!board.contains(target) &&
            target !== page.body &&
            !target.closest('.board-page .site-header'))
        )
          return;
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) return;
        const trigger =
          /^(board-|ddd-)[a-z-]+$/.test(target.id) && !target.closest('.ddd-panel')
            ? target.id
            : '';
        if (!board.querySelector('.ddd-panel')) captureUntilFocus(target);
        Queue.offerUnsafe(queue, Ddd.Action.OpenedElement({ role: 'bounded-context', trigger }));
      };
      page.addEventListener('keydown', shortcut, { capture: true, signal: scope.signal });
      return () => scope.abort();
    });
    return Effect.acquireRelease(watch, Effect.sync);
  });
}
