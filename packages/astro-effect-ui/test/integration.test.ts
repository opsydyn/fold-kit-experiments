import type { AstroIntegration } from 'astro';
import { expect, test } from 'vitest';

import effectUi from '../src/index';

type Injected = Readonly<{ filename: string; content: string }>;
type ConfigDone = NonNullable<AstroIntegration['hooks']['astro:config:done']>;

/** Runs the integration's `astro:config:done` hook and returns the types it injects. */
async function injectedBy(integration: AstroIntegration): Promise<ReadonlyArray<Injected>> {
  const injected: Array<Injected> = [];
  const injectTypes = (type: Injected) => {
    injected.push(type);
    return new URL(`file:///project/.astro/integrations/astro-effect-ui/${type.filename}`);
  };
  // SAFETY: the hook reads `injectTypes` alone; the rest of Astro's argument is not needed here.
  // oxlint-disable-next-line anti-slop/no-chained-type-assertions -- Astro's hook argument has a dozen fields the hook never reads.
  const context = { injectTypes } as unknown as Parameters<ConfigDone>[0];
  await integration.hooks['astro:config:done']?.(context);
  return injected;
}

test('declares client:interaction for the type check when the directive is registered', async () => {
  const [types, ...others] = await injectedBy(effectUi());
  expect(others).toEqual([]);
  expect(types?.filename).toBe('client-directives.d.ts');
  // A global declaration: Astro 5, 6 and 7 read directives from `Astro.ClientDirectives`.
  expect(types?.content).toContain('declare namespace Astro');
  expect(types?.content).toContain('interface ClientDirectives');
  expect(types?.content).toContain(
    "'client:interaction'?: boolean | { readonly hover?: boolean };",
  );
  expect(types?.content).not.toMatch(/^\s*(?:import|export)\b/m);
});

test('declares nothing when the directive is switched off', async () => {
  expect(await injectedBy(effectUi({ interaction: false }))).toEqual([]);
});
