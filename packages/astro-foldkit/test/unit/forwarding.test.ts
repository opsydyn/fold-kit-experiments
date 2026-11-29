import { expect, test } from 'bun:test';

import effectUi from '@opsydyn/astro-effect-ui';
import { astroComponent } from '@opsydyn/astro-effect-ui/component';
import { defineIslands } from '@opsydyn/astro-effect-ui/runtime';

import { astroComponent as forwardedComponent } from '../../src/component';
import forwarded, { effectUi as named } from '../../src/index';
import { defineIslands as forwardedIslands } from '../../src/runtime';

test('the existing package forwards the exact standalone integration, component adapter and island runtime', () => {
  expect(forwarded).toBe(effectUi);
  expect(named).toBe(effectUi);
  expect(forwardedComponent).toBe(astroComponent);
  expect(forwardedIslands).toBe(defineIslands);
  expect(forwarded({ interaction: false }).name).toBe('astro-effect-ui');
});
