import { afterEach, expect, it, vi } from 'vitest';

import { bindGallery } from './gallery-preload';

afterEach(() => {
  document.head.replaceChildren();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

function setup(saveData = false) {
  document.body.innerHTML =
    '<div data-bar-imports="shared.js"><astro-island ssr component-url="/base/bars.js" renderer-url="https://cdn.example/client.js"><div data-active-bar=""></div></astro-island></div>';
  const chart = document.querySelector('[data-active-bar]');
  if (!chart) throw new Error('Missing chart fixture');
  const target = chart;
  const disconnect = vi.fn();
  const observe = vi.fn();
  let notify = (isIntersecting: boolean) => {
    void isIntersecting;
  };
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean; target: Element }[]) => void) {
        notify = (isIntersecting) => callback([{ isIntersecting, target }]);
      }
      observe = observe;
      disconnect = disconnect;
    },
  );
  bindGallery(saveData);
  return { chart, notify, observe, disconnect };
}
const hints = () =>
  Array.from(document.head.querySelectorAll('link[rel=modulepreload]'), (el) =>
    el.getAttribute('href'),
  );
it('warms the two entries and static graph once near a fixed chart without activating it', () => {
  const { chart, notify, observe, disconnect } = setup();
  expect(observe).toHaveBeenCalledWith(chart);
  notify(false);
  expect(hints()).toEqual([]);
  notify(true);
  expect(hints()).toEqual([
    new URL('/base/bars.js', document.baseURI).href,
    'https://cdn.example/client.js',
    new URL('/base/shared.js', document.baseURI).href,
  ]);
  expect(disconnect).toHaveBeenCalled();
  chart.dispatchEvent(new Event('focusin'));
  expect(hints()).toHaveLength(3);
  expect(chart.closest('[ssr]')).not.toBeNull();
});
it('keeps Save-Data on the existing intent-only path', () => {
  const { chart, observe } = setup(true);
  expect(observe).not.toHaveBeenCalled();
  expect(hints()).toEqual([]);
  chart.dispatchEvent(new Event('pointerdown'));
  expect(hints()).toEqual([new URL('/base/shared.js', document.baseURI).href]);
});
it('handles input before the observer fires and ignores stale callbacks', () => {
  const { chart, notify } = setup();
  chart.dispatchEvent(new Event('focusin'));
  notify(true);
  expect(hints()).toHaveLength(1);
});
it('leaves a page being swapped out without active observers or intent listeners', () => {
  const { chart, notify, disconnect } = setup();
  document.dispatchEvent(new Event('astro:before-swap'));
  chart.dispatchEvent(new Event('focusin'));
  notify(true);
  expect(disconnect).toHaveBeenCalledTimes(1);
  expect(hints()).toEqual([]);
});
