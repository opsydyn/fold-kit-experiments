import type { ClientDirective } from 'astro';
import { expect, test } from 'vitest';

import interaction from '../src/directive-interaction';

type Options = Parameters<ClientDirective>[1];

const options = (value: string | { readonly hover: boolean }): Options => ({
  name: 'interaction',
  // SAFETY: Astro types a directive's value as a string, and passes an object written
  // as `client:interaction={{ hover: true }}` through as it is.
  value: value as string,
});

/** An island as the server renders it, and a `load` that records when it hydrates. */
function setUp(html: string) {
  const island = document.createElement('astro-island');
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
