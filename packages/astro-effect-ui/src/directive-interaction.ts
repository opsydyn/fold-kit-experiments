import type { ClientDirective } from 'astro';

type Options = Readonly<{ hover?: boolean; preload?: 'idle' | 'visible' }>;

/** What went wrong while an island's code was fetched or its component hydrated. */
type HydrationError = Readonly<{ error: unknown }>;

const optionsOf = (value: string | Options | null): Options =>
  value instanceof Object ? value : {};

const triggers = ['pointerdown', 'focusin', 'keydown', 'pointerover'] as const;

/** How many times an island's code is asked for before the island is left as markup. */
const ATTEMPTS = 3;

/**
 * Islands this directive is waiting on. Astro runs a directive again whenever its island
 * is put back in the document, as slot content is while its parent island hydrates.
 */
const armed = new WeakSet<HTMLElement>();

/**
 * Hydrate on the reader's first press, focus, key or (with `hover`) mouse-over.
 *
 * Clicks made while the island loads are held and replayed once Effect UI has adopted
 * the tree; Effect UI itself reads pending form edits from adopted browser controls.
 *
 * A mouse resting on the island is replayed too. The browser sent its
 * `mouseenter` events before anything listened, and sends no more until the
 * pointer crosses another element, so the adopted tree is told what the
 * pointer is already over: one `mouseenter` for each element under it, the
 * outermost first, as the browser sends them.
 *
 * With `preload`, the island's code is fetched when the browser is idle or the island
 * nears the viewport, so the first interaction only has to hydrate.
 *
 * Code that fails to load is asked for again on the next interaction. A component that
 * fails to hydrate is not retried. Either way the island keeps its server markup, and
 * the failure is raised as `astro:hydration-error`, as Astro's own directives do.
 */
const interaction: ClientDirective = (load, options, island) => {
  const root = island.querySelector(':scope > [data-effect-ui-root]');
  const window = island.ownerDocument.defaultView;
  const { hover = false, preload } = optionsOf(options.value);
  if (!root || !window) {
    void load().then((hydrate) => hydrate());
    return;
  }
  // Already waiting, or already hydrated: Astro clears `ssr` once an island has hydrated.
  if (armed.has(island) || !island.hasAttribute('ssr')) return;
  armed.add(island);

  const clicks: Array<Readonly<{ target: Element; event: MouseEvent }>> = [];
  let started = false;
  let removed = false;
  let attempts = 0;
  let loading: ReturnType<typeof load> | undefined;
  let cancelPreload = () => {};
  // Where a mouse pointer rests in the island, if it does: the last element it entered.
  let rest: Readonly<{ target: Element; x: number; y: number }> | undefined;
  const stop = () => {
    armed.delete(island);
    cancelPreload();
    for (const type of triggers) island.removeEventListener(type, start, true);
    island.removeEventListener('pointerover', trackRest, true);
    island.removeEventListener('pointerout', trackRest, true);
    island.removeEventListener('click', captureClick, true);
    island.removeEventListener('astro:unmount', onUnmount);
  };
  const onUnmount = () => {
    removed = true;
    stop();
  };
  const gone = () => removed || !island.isConnected;
  const report = (detail: HydrationError) => {
    const event = new window.CustomEvent('astro:hydration-error', {
      cancelable: true,
      bubbles: true,
      composed: true,
      detail: { ...detail, componentUrl: island.getAttribute('component-url') },
    });
    if (island.dispatchEvent(event)) {
      console.error('Could not activate the Effect UI island.', detail.error);
    }
  };
  /** The island's code, fetched once until a fetch fails. */
  const fetchCode = () => (loading ??= load());
  const targetInsideRoot = (event: Event) => {
    const target = event.target;
    return target instanceof window.Element &&
      root.contains(target) &&
      target.closest('astro-island') === island
      ? target
      : null;
  };
  const trackRest = (event: Event) => {
    if (
      !(event instanceof window.MouseEvent) ||
      !('pointerType' in event) ||
      event.pointerType !== 'mouse'
    )
      return;
    const target = event.type === 'pointerover' ? targetInsideRoot(event) : null;
    rest = target === null ? undefined : { target, x: event.clientX, y: event.clientY };
  };
  const replayHover = () => {
    if (rest === undefined || !root.contains(rest.target)) return;
    const entered: Array<Element> = [];
    for (
      let element: Element | null = rest.target;
      element !== null && element !== root;
      element = element.parentElement
    ) {
      entered.unshift(element);
    }
    for (const element of entered) {
      element.dispatchEvent(
        new window.MouseEvent('mouseenter', { clientX: rest.x, clientY: rest.y }),
      );
    }
  };
  const replayClicks = () => {
    for (const { target, event } of clicks) {
      if (
        root.contains(target) &&
        target.closest('astro-island') === island &&
        target.closest(':disabled') === null
      ) {
        target.dispatchEvent(new window.MouseEvent('click', event));
      }
    }
  };
  /** The code did not arrive: wait for another interaction, up to the limit. */
  const retryLater = () => {
    loading = undefined;
    clicks.length = 0;
    started = false;
    if (attempts >= ATTEMPTS) stop();
  };
  const hydrated = () => {
    if (gone()) return;
    // Astro clears `ssr` once an island has hydrated. From Astro 7 a failed import is
    // reported by Astro and answered with a hydrator that does nothing.
    if (island.hasAttribute('ssr')) return retryLater();
    stop();
    replayHover();
    replayClicks();
  };
  const hydrateNow = () =>
    fetchCode()
      .then(
        (hydrate) =>
          gone()
            ? undefined
            : // Astro's stand-in for code it could not load returns nothing, not a promise.
              Promise.resolve()
                .then(hydrate)
                .then(hydrated, (error) => {
                  stop();
                  report({ error });
                }),
        (error) => {
          if (!gone()) report({ error });
          retryLater();
        },
      )
      .catch((error) => console.error('Could not activate the Effect UI island.', error));
  const start = (event: Event) => {
    if (started || !targetInsideRoot(event)) return;
    if (
      event.type === 'pointerover' &&
      (!hover || !('pointerType' in event) || event.pointerType !== 'mouse')
    )
      return;
    started = true;
    attempts += 1;
    void hydrateNow();
  };
  const captureClick = (event: MouseEvent) => {
    const target = targetInsideRoot(event);
    if (!target) return;
    start(event);
    // Links and native control edits retain their browser behavior during adoption.
    if (target.closest('a[href], label, input[type="checkbox"], input[type="radio"]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    clicks.push({ target, event });
  };
  const preloadCode = () => {
    cancelPreload = () => {};
    // A failed preload is not reported here: the interaction asks again and reports.
    if (!started) void fetchCode().catch(() => (loading = undefined));
  };

  // Registered before the triggers, so the hover that starts hydration is already tracked.
  island.addEventListener('pointerover', trackRest, true);
  island.addEventListener('pointerout', trackRest, true);
  for (const type of triggers) island.addEventListener(type, start, true);
  island.addEventListener('click', captureClick, true);
  island.addEventListener('astro:unmount', onUnmount, { once: true });

  if (preload === 'idle') {
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(preloadCode);
      cancelPreload = () => window.cancelIdleCallback(id);
    } else {
      const id = setTimeout(preloadCode, 200);
      cancelPreload = () => clearTimeout(id);
    }
  } else if (preload === 'visible' && 'IntersectionObserver' in window) {
    // An island is `display: contents`, so its children are what can be seen.
    const observer = new window.IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          preloadCode();
        }
      },
      { rootMargin: '200px' },
    );
    for (const child of island.children) observer.observe(child);
    cancelPreload = () => observer.disconnect();
  }
};

export default interaction;
