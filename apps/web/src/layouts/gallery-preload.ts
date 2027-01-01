// Only fixed bars share the graph emitted by galleryIntent. Astro still owns
// activation and input replay. Links fetch modules without executing them.
export function bindGallery(saveData: boolean) {
  const gallery = document.querySelector('[data-bar-imports]');
  const files = gallery?.getAttribute('data-bar-imports');
  if (!gallery || !files || files === 'pending') return;

  const listeners = new AbortController();
  let observer: IntersectionObserver | undefined;
  const stop = () => {
    listeners.abort();
    observer?.disconnect();
  };
  const warm = (target: Element, approach: boolean) => {
    if (listeners.signal.aborted) return;
    const island = target.closest('[data-active-bar]')?.closest('astro-island[ssr]');
    const entry = island?.getAttribute('component-url');
    const renderer = island?.getAttribute('renderer-url');
    if (!entry || !renderer) return;
    stop();
    const component = new URL(entry, document.baseURI);
    // On immediate input Astro already imports both entries.
    const urls = approach ? [component.href, new URL(renderer, document.baseURI).href] : [];
    for (const file of files.split(' ')) urls.push(new URL(file, component).href);
    for (const href of new Set(urls)) {
      const hint = document.createElement('link');
      hint.rel = 'modulepreload';
      hint.href = href;
      document.head.append(hint);
    }
  };
  const intent = (event: Event) => {
    if (!(event.target instanceof Element)) return;
    if (
      event instanceof PointerEvent &&
      event.type === 'pointerover' &&
      event.pointerType !== 'mouse'
    )
      return;
    warm(event.target, false);
  };
  for (const type of ['focusin', 'pointerdown', 'pointerover'])
    gallery.addEventListener(type, intent, { capture: true, signal: listeners.signal });
  document.addEventListener('astro:before-swap', stop, { once: true, signal: listeners.signal });
  if (saveData || !globalThis.IntersectionObserver) return;
  const charts = gallery.querySelectorAll('[data-active-bar]');
  observer = new IntersectionObserver(
    (entries) => {
      const near = entries.find((entry) => entry.isIntersecting);
      if (near) warm(near.target, true);
    },
    { rootMargin: '480px 0px' },
  );
  charts.forEach((chart) => observer?.observe(chart));
}
