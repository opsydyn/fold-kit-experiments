import type { ClientDirective } from 'astro';

type Options = Readonly<{ hover?: boolean; preload?: 'idle' | 'visible' }>;

const optionsOf = (value: string | Options | null): Options =>
  value instanceof Object ? value : {};

/** How many times an island's code is asked for before the island is left as markup. */
const ATTEMPTS = 3;

/**
 * Islands this directive is waiting on. Astro runs a directive again whenever its island
 * is put back in the document, as slot content is while its parent island hydrates.
 */
const armed = new WeakMap<Element, () => void>();
const interactionIsland = 'astro-island[client=interaction]';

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
  const { hover, preload } = optionsOf(options.value);
  if (!root || !window) {
    void load().then((hydrate) => hydrate());
    return;
  }
  // Already waiting, or already hydrated: Astro clears `ssr` once an island has hydrated.
  if (armed.has(island) || !island.hasAttribute('ssr')) return;
  const listeners = new window.AbortController();
  const capture = { capture: true, signal: listeners.signal };
  const pending = new Map<Element, Array<() => void>>();
  let started = false;
  let attempts = 0;
  let loading: ReturnType<typeof load> | undefined;
  let cancelPreload = () => {};
  let waiting: AbortController | undefined;
  // Where a mouse pointer rests in the island, if it does: the last element it entered.
  let rest: Readonly<{ target: Element; clientX: number; clientY: number }> | undefined;
  const stop = () => {
    armed.delete(island);
    waiting?.abort();
    cancelPreload();
    listeners.abort();
  };
  const gone = () => listeners.signal.aborted || !island.isConnected;
  /** The island's code, fetched once until a fetch fails. */
  const fetchCode = () => (loading ??= load());
  const targetInsideRoot = (event: Event) => {
    const target = event.target;
    return target instanceof window.Element && root.contains(target) ? target : null;
  };
  // Only the pending island itself can finish this wait. An error from
  // another island can bubble past it while a sibling is still loading.
  const watch = (node: Element, done: (ready: boolean) => void) => {
    const controller = new window.AbortController();
    const finish = (event: Event) => {
      if (event.target !== node) return;
      controller.abort();
      done(event.type === 'astro:hydrate');
    };
    for (const type of ['astro:hydrate', 'astro:hydration-error', 'astro:unmount']) {
      node.addEventListener(type, finish, { signal: controller.signal });
    }
    return controller;
  };
  const trackRest = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    const target = event.type === 'pointerover' ? targetInsideRoot(event) : null;
    rest =
      target?.closest('astro-island') === island
        ? { target, clientX: event.clientX, clientY: event.clientY }
        : undefined;
    if (hover && rest) begin();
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
      element.dispatchEvent(new window.MouseEvent('mouseenter', rest));
    }
  };
  const hold = (event: Event, owner: Element, queue: Array<() => void>) => {
    const target = targetInsideRoot(event);
    if (target?.closest('astro-island') !== owner) return;
    const key = event instanceof window.KeyboardEvent;
    // Arrows belong only to a focused surface that opted in. Leave native controls alone.
    if (
      key
        ? !event.key.startsWith('Arrow') ||
          event.isComposing ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          !target.matches('[data-effect-ui-arrows]:focus')
        : !(event instanceof window.MouseEvent) ||
          target.closest('a[href], label, input[type=checkbox], input[type=radio]')
    )
      return;
    event.preventDefault();
    event.stopImmediatePropagation();
    queue.push(() => {
      if (
        island.isConnected &&
        root.contains(target) &&
        target.closest('astro-island') === owner &&
        (key ? target.matches(':focus') : !target.closest(':disabled'))
      ) {
        target.dispatchEvent(
          key ? new window.KeyboardEvent('keydown', event) : new window.MouseEvent('click', event),
        );
      }
    });
  };
  /** The code did not arrive: wait for another interaction, up to the limit. */
  const retryLater = () => {
    loading = undefined;
    pending.clear();
    started = false;
    if (attempts >= ATTEMPTS) stop();
  };
  const hydrateNow = async () => {
    // A failed download can be retried. An exception from the hydrator is final.
    let hydrate;
    // oxlint-disable-next-line linteffect/no-try-catch -- Astro can throw before returning a promise.
    try {
      hydrate = await fetchCode();
      if (!gone()) await hydrate();
    } catch (error) {
      if (gone()) return;
      if (hydrate) stop();
      else retryLater();
      const event = new window.CustomEvent('astro:hydration-error', {
        cancelable: true,
        bubbles: true,
        composed: true,
        detail: { error, componentUrl: island.getAttribute('component-url') },
      });
      if (island.dispatchEvent(event)) console.error(error);
      return;
    }
    if (gone()) return;
    // Astro 7 reports a failed import itself and supplies a no-op hydrator.
    if (island.hasAttribute('ssr')) return retryLater();
    stop();
    replayHover();
    for (const [owner, queue] of pending) {
      const replay = () => {
        for (const click of queue) click();
      };
      // The parent can finish between pointerdown and click. A pending
      // client:load child needs its own listener until Astro adopts it.
      if (owner.hasAttribute('ssr')) {
        const { signal } = watch(owner, (ready) => {
          if (ready) replay();
        });
        owner.addEventListener('click', (event) => hold(event, owner, queue), {
          capture: true,
          signal,
        });
      } else replay();
    }
  };
  const begin = () => {
    if (started) return;
    const parent = island.parentElement?.closest('astro-island[ssr]');
    if (parent) {
      // Astro's hydrate() returns early while a parent is pending. Fetch in
      // parallel, then adopt in document order without spending a retry.
      preloadCode();
      started = true;
      waiting = watch(parent, (ready) => {
        started = false;
        if (ready && !gone()) begin();
        else pending.clear();
      });
      const ancestor = parent.closest(interactionIsland);
      if (ancestor) armed.get(ancestor)?.();
      return;
    }
    started = true;
    attempts += 1;
    void hydrateNow();
  };
  const start = (event: Event) => {
    const owner = targetInsideRoot(event)?.closest('astro-island');
    if (!owner) return;
    // An interaction child buffers its own pending. A native load child
    // waits for us, so we hold its pending until both hosts are ready.
    if (
      owner !== island &&
      !(
        owner.matches('[client=load][ssr]') &&
        owner.parentElement?.closest(interactionIsland) === island &&
        owner.querySelector(':scope > [data-effect-ui-root]')
      )
    )
      return;
    begin();
    const queue = pending.get(owner) ?? [];
    pending.set(owner, queue);
    if (event.type === 'click' || event.type === 'keydown') hold(event, owner, queue);
  };
  const preloadCode = () => {
    cancelPreload();
    // A failed preload is not reported here: the interaction asks again and reports.
    if (!started) void fetchCode().catch(() => (loading = undefined));
  };

  armed.set(island, begin);
  island.addEventListener('pointerover', trackRest, capture);
  island.addEventListener('pointerout', trackRest, capture);
  for (const type of ['pointerdown', 'focusin', 'keydown', 'click']) {
    island.addEventListener(type, start, capture);
  }
  island.addEventListener('astro:unmount', stop, { signal: listeners.signal });

  // Server markers alone give the reader nothing to interact with.
  if (root.hasAttribute('data-effect-ui-deferred')) begin();
  else if (preload === 'idle') {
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
          preloadCode();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(root);
    cancelPreload = () => observer.disconnect();
  }
};

export default interaction;
