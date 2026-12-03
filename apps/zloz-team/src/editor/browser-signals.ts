import { Effect, Queue, Stream } from 'effect';

import { motionQuery, prefersReducedMotion } from '../appearance/preferences';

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
