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
 * Every `milliseconds`, and once at the start: where the pointer last was over the surface,
 * in the surface's own pixels, or null before it has been there. The position is kept here
 * and not in a Model, so a pointer move over the canvas renders nothing.
 */
export function surfacePointerTicks(surfaceId: string, milliseconds: number) {
  return Stream.callback<{ readonly x: number; readonly y: number } | null>((queue) => {
    const watch = Effect.sync(() => {
      const page = document;
      let last: { readonly x: number; readonly y: number } | null = null;
      const moved = (event: PointerEvent) => {
        const surface = page.getElementById(surfaceId);
        if (surface && event.target instanceof Node && surface.contains(event.target))
          last = { x: event.clientX, y: event.clientY };
      };
      const sample = () => {
        const surface = page.getElementById(surfaceId);
        if (!surface || last === null) return Queue.offerUnsafe(queue, null);
        const rect = surface.getBoundingClientRect();
        return Queue.offerUnsafe(queue, { x: last.x - rect.left, y: last.y - rect.top });
      };
      page.addEventListener('pointermove', moved, { passive: true });
      sample();
      const timer = setInterval(sample, milliseconds);
      return () => {
        clearInterval(timer);
        page.removeEventListener('pointermove', moved);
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
