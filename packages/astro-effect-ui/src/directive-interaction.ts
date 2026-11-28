import type { ClientDirective } from 'astro';

const enablesHover = (value: string | { readonly hover?: boolean } | null): boolean =>
  value instanceof Object && value.hover === true;

const triggers = ['pointerdown', 'focusin', 'keydown', 'pointerover'] as const;

/**
 * Preserve clicks while the renderer waits for Effect UI to adopt the tree.
 * Effect UI itself reads pending form edits from adopted browser controls.
 *
 * A mouse resting on the island is replayed too. The browser sent its
 * `mouseenter` events before anything listened, and sends no more until the
 * pointer crosses another element, so the adopted tree is told what the
 * pointer is already over: one `mouseenter` for each element under it, the
 * outermost first, as the browser sends them.
 */
const interaction: ClientDirective = (load, options, island) => {
  const root = island.querySelector(':scope > [data-effect-ui-root]');
  const window = island.ownerDocument.defaultView;
  const hover = enablesHover(options.value);
  if (!root || !window) {
    void load().then((hydrate) => hydrate());
    return;
  }

  const clicks: Array<Readonly<{ target: Element; event: MouseEvent }>> = [];
  let started = false;
  let removed = false;
  // Where a mouse pointer rests in the island, if it does: the last element it entered.
  let rest: Readonly<{ target: Element; x: number; y: number }> | undefined;
  const stop = () => {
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
  const start = (event: Event) => {
    if (started || !targetInsideRoot(event)) return;
    if (
      event.type === 'pointerover' &&
      (!hover || !('pointerType' in event) || event.pointerType !== 'mouse')
    )
      return;
    started = true;
    void load()
      .then((hydrate) => (removed || !island.isConnected ? undefined : hydrate()))
      .then(() => {
        stop();
        if (removed || !island.isConnected) return;
        replayHover();
        for (const { target, event } of clicks) {
          if (
            root.contains(target) &&
            target.closest('astro-island') === island &&
            target.closest(':disabled') === null
          ) {
            target.dispatchEvent(new window.MouseEvent('click', event));
          }
        }
      })
      .catch((error) => {
        stop();
        console.error('Could not activate the Effect UI island.', error);
      });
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

  // Registered before the triggers, so the hover that starts hydration is already tracked.
  island.addEventListener('pointerover', trackRest, true);
  island.addEventListener('pointerout', trackRest, true);
  for (const type of triggers) island.addEventListener(type, start, true);
  island.addEventListener('click', captureClick, true);
  island.addEventListener('astro:unmount', onUnmount, { once: true });
};

export default interaction;
