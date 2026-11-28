import type { ClientDirective } from 'astro';
import { Data } from 'effect';
import { expect, test, vi } from 'vitest';

import interaction from '../src/directive-interaction';

type Options = Parameters<ClientDirective>[1];

type Value = string | { readonly hover?: boolean; readonly preload?: 'idle' | 'visible' };

const options = (value: Value): Options => ({
  name: 'interaction',
  // SAFETY: Astro types a directive's value as a string, and passes an object written
  // as `client:interaction={{ hover: true }}` through as it is.
  value: value as string,
});

/** An island as the server renders it, and a `load` that records when it hydrates. */
function setUp(html: string) {
  const island = document.createElement('astro-island');
  // Astro marks a server-rendered island with `ssr` until it has hydrated.
  island.setAttribute('ssr', '');
  island.innerHTML = `<div data-effect-ui-root>${html}</div>`;
  document.body.replaceChildren(island);
  const log: Array<string> = [];
  let loads = 0;
  const listen = (selector: string, type: string) =>
    island.querySelector(selector)?.addEventListener(type, () => log.push(`${type} ${selector}`));
  // Hydration is when handlers exist: what `onHydrate` attaches hears only later events.
  const load = (onHydrate: () => void) => async () => {
    loads += 1;
    return async () => {
      log.push('hydrated');
      island.removeAttribute('ssr');
      onHydrate();
    };
  };
  const settled = () => new Promise((resolve) => setTimeout(resolve, 0));
  return { island, log, load, listen, settled, loads: () => loads };
}

const pointer = (type: string, pointerType: string, at = { clientX: 12, clientY: 34 }) =>
  new PointerEvent(type, { bubbles: true, pointerType, ...at });

test('a press, a focus or a key hydrates once; a mouse passing over does not', async () => {
  const { island, load, loads, settled } = setUp('<button>Add</button>');
  interaction(
    load(() => undefined),
    options(''),
    island,
  );
  const button = island.querySelector('button');
  button?.dispatchEvent(pointer('pointerover', 'mouse'));
  await settled();
  expect(loads()).toBe(0);
  button?.dispatchEvent(pointer('pointerdown', 'mouse'));
  button?.dispatchEvent(new Event('focusin', { bubbles: true }));
  await settled();
  expect(loads()).toBe(1);
});

test('with hover, a mouse entering hydrates and a touch passing over does not', async () => {
  const { island, load, loads, settled } = setUp('<button>Add</button>');
  interaction(
    load(() => undefined),
    options({ hover: true }),
    island,
  );
  const button = island.querySelector('button');
  button?.dispatchEvent(pointer('pointerover', 'touch'));
  await settled();
  expect(loads()).toBe(0);
  button?.dispatchEvent(pointer('pointerover', 'mouse'));
  await settled();
  expect(loads()).toBe(1);
});

test('a click made while loading is held, then replayed once the island has hydrated', async () => {
  const { island, load, listen, log, settled } = setUp('<button>Add</button>');
  interaction(
    load(() => listen('button', 'click')),
    options(''),
    island,
  );
  const button = island.querySelector('button');
  button?.dispatchEvent(pointer('pointerdown', 'mouse'));
  button?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  expect(log).toEqual([]);
  await settled();
  expect(log).toEqual(['hydrated', 'click button']);
});

test('a mouse resting on the island is replayed as mouseenter, outermost first', async () => {
  const { island, load, listen, log, settled } = setUp(
    '<figure><svg><rect class="bar"></rect></svg></figure><p>Other</p>',
  );
  const hydrate = () => {
    listen('figure', 'mouseenter');
    listen('.bar', 'mouseenter');
    listen('p', 'mouseenter');
  };
  interaction(load(hydrate), options({ hover: true }), island);
  const bar = island.querySelector('.bar');
  const entered: Array<number> = [];
  bar?.addEventListener('mouseenter', (event) =>
    entered.push(event instanceof MouseEvent ? event.clientX : -1),
  );
  bar?.dispatchEvent(pointer('pointerover', 'mouse'));
  await settled();
  // Each element under the pointer hears one mouseenter, at the pointer's position.
  expect(log).toEqual(['hydrated', 'mouseenter figure', 'mouseenter .bar']);
  expect(entered).toEqual([12]);
});

test('nothing is replayed for a pointer that left, or for a touch', async () => {
  const left = setUp('<button>Add</button>');
  interaction(
    left.load(() => left.listen('button', 'mouseenter')),
    options({ hover: true }),
    left.island,
  );
  const button = left.island.querySelector('button');
  button?.dispatchEvent(pointer('pointerover', 'mouse'));
  button?.dispatchEvent(pointer('pointerout', 'mouse'));
  await left.settled();
  expect(left.log).toEqual(['hydrated']);

  const touched = setUp('<button>Add</button>');
  interaction(
    touched.load(() => touched.listen('button', 'mouseenter')),
    options(''),
    touched.island,
  );
  const tapped = touched.island.querySelector('button');
  tapped?.dispatchEvent(pointer('pointerover', 'touch'));
  tapped?.dispatchEvent(pointer('pointerdown', 'touch'));
  await touched.settled();
  expect(touched.log).toEqual(['hydrated']);
});

test('an island without server markup hydrates at once', async () => {
  const island = document.createElement('astro-island');
  document.body.replaceChildren(island);
  let hydrated = false;
  interaction(
    async () => async () => {
      hydrated = true;
    },
    options(''),
    island,
  );
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(hydrated).toBe(true);
});

class Offline extends Data.TaggedError('Offline')<{ readonly attempt: number }> {}

/** The errors an island raises as `astro:hydration-error`, kept out of the console. */
function reported(island: HTMLElement) {
  const errors: Array<unknown> = [];
  island.addEventListener('astro:hydration-error', (event) => {
    event.preventDefault();
    if (event instanceof CustomEvent) errors.push(event.detail.error);
  });
  return errors;
}

const press = (island: HTMLElement) =>
  island.querySelector('button')?.dispatchEvent(pointer('pointerdown', 'mouse'));

test('code that fails to load is reported and asked for again on the next interaction', async () => {
  const { island, listen, log, settled } = setUp('<button>Add</button>');
  const errors = reported(island);
  let attempt = 0;
  const load = async () => {
    attempt += 1;
    if (attempt === 1) throw new Offline({ attempt });
    return async () => {
      log.push('hydrated');
      island.removeAttribute('ssr');
      listen('button', 'click');
    };
  };
  interaction(load, options(''), island);
  const button = island.querySelector('button');
  press(island);
  button?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  await settled();
  expect(errors).toEqual([new Offline({ attempt: 1 })]);
  expect(log).toEqual([]);

  // The click made during the failed attempt is dropped; the next one is replayed.
  press(island);
  button?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  await settled();
  expect(log).toEqual(['hydrated', 'click button']);
  expect(errors).toHaveLength(1);
});

test('an island Astro could not load stays armed, then is left as markup', async () => {
  const { island, settled } = setUp('<button>Add</button>');
  // From Astro 7 a failed import is reported by Astro and answered with a no-op, and
  // the island keeps the `ssr` attribute that hydration clears.
  const errors = reported(island);
  let loads = 0;
  const nothing = (): void => undefined;
  // SAFETY: Astro types a hydrator as returning a promise; its stand-in returns nothing.
  const standIn = nothing as () => Promise<void>;
  const load = async () => {
    loads += 1;
    return standIn;
  };
  interaction(load, options(''), island);
  for (const expected of [1, 2, 3, 3]) {
    press(island);
    await settled();
    expect(loads).toBe(expected);
  }
  expect(errors).toEqual([]);
  // Left alone, a click reaches the page as it would without the directive.
  const click = new MouseEvent('click', { bubbles: true, cancelable: true });
  island.querySelector('button')?.dispatchEvent(click);
  expect(click.defaultPrevented).toBe(false);
});

test('a component that fails to hydrate is reported once and not retried', async () => {
  const { island, settled } = setUp('<button>Add</button>');
  const errors = reported(island);
  let loads = 0;
  const load = async () => {
    loads += 1;
    return async () => {
      throw new Offline({ attempt: loads });
    };
  };
  interaction(load, options(''), island);
  press(island);
  await settled();
  press(island);
  await settled();
  expect(loads).toBe(1);
  expect(errors).toEqual([new Offline({ attempt: 1 })]);
});

test('preload fetches the code when the browser is idle and hydrates only on interaction', async () => {
  vi.useFakeTimers();
  const { island, load, loads, log } = setUp('<button>Add</button>');
  interaction(
    load(() => undefined),
    options({ preload: 'idle' }),
    island,
  );
  expect(loads()).toBe(0);
  await vi.advanceTimersByTimeAsync(250);
  expect(loads()).toBe(1);
  expect(log).toEqual([]);

  press(island);
  await vi.advanceTimersByTimeAsync(0);
  vi.useRealTimers();
  expect(loads()).toBe(1);
  expect(log).toEqual(['hydrated']);
});

test('preload can wait until the island nears the viewport', async () => {
  const observed: Array<Element> = [];
  let intersect = (_entries: ReadonlyArray<{ isIntersecting: boolean }>) => {};
  class Observer {
    constructor(callback: typeof intersect) {
      intersect = callback;
    }
    observe(element: Element) {
      observed.push(element);
    }
    disconnect() {}
  }
  vi.stubGlobal('IntersectionObserver', Observer);
  const { island, load, loads, settled } = setUp('<button>Add</button>');
  interaction(
    load(() => undefined),
    options({ preload: 'visible' }),
    island,
  );
  vi.unstubAllGlobals();
  expect(observed).toEqual([...island.children]);
  intersect([{ isIntersecting: false }]);
  await settled();
  expect(loads()).toBe(0);
  intersect([{ isIntersecting: true }]);
  await settled();
  expect(loads()).toBe(1);
});

test('an island put back in the document is not armed twice, nor once it has hydrated', async () => {
  const { island, load, listen, log, loads, settled } = setUp('<button>Add</button>');
  const start = () =>
    interaction(
      load(() => listen('button', 'click')),
      options(''),
      island,
    );
  // Astro runs the directive again when the island is detached and attached, as slot
  // content is while the island around it hydrates.
  start();
  start();
  const button = island.querySelector('button');
  press(island);
  button?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  await settled();
  expect(loads()).toBe(1);
  expect(log).toEqual(['hydrated', 'click button']);

  start();
  press(island);
  await settled();
  expect(loads()).toBe(1);
});
