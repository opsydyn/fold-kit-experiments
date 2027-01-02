import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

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
  expect(types?.content).toContain("'client:interaction'?:");
  expect(types?.content).toContain(
    "{ readonly hover?: boolean; readonly preload?: 'idle' | 'visible' }",
  );
  expect(types?.content).not.toMatch(/^\s*(?:import|export)\b/m);
});

test('declares nothing when the directive is switched off', async () => {
  expect(await injectedBy(effectUi({ interaction: false }))).toEqual([]);
});

type Setup = NonNullable<AstroIntegration['hooks']['astro:config:setup']>;
type Update = Parameters<Parameters<Setup>[0]['updateConfig']>[0];
type Registered = Parameters<Parameters<Setup>[0]['addRenderer']>[0];

/** Runs the integration's `astro:config:setup` hook in a project at `root`. */
function setUpIn(root: string, integration: AstroIntegration) {
  const updates: Array<Update> = [];
  const renderers: Array<Registered> = [];
  const codegen = pathToFileURL(join(root, '.astro', 'integrations', 'astro-effect-ui') + '/');
  // SAFETY: the hook reads these five members alone.
  // oxlint-disable-next-line anti-slop/no-chained-type-assertions -- Astro's hook argument has a dozen fields the hook never reads.
  const context = {
    addClientDirective: () => undefined,
    addRenderer: (renderer: Registered) => renderers.push(renderer),
    config: { root: pathToFileURL(root + '/') },
    createCodegenDir: () => codegen,
    updateConfig: (config: Update) => updates.push(config),
  } as unknown as Parameters<Setup>[0];
  void integration.hooks['astro:config:setup']?.(context);
  return { updates, renderers };
}

test('prebundles Effect and Effect UI and resolves each of them once', () => {
  const { updates, renderers } = setUpIn('/project', effectUi());
  expect(updates).toEqual([
    {
      vite: {
        optimizeDeps: {
          include: ['effect', 'effect/ui', 'effect/ui/html'],
          exclude: ['@opsydyn/astro-effect-ui', '@opsydyn/astro-foldkit'],
        },
        resolve: { dedupe: ['effect'] },
      },
    },
  ]);
  // With no runtime module the renderer's own entries are registered as they are.
  expect(renderers[0]?.serverEntrypoint).toMatch(/src\/server\.ts$/);
  expect(renderers[0]?.clientEntrypoint).toMatch(/src\/client\.ts$/);
});

test('a runtime module gets a generated entry that makes the renderer with it', () => {
  const root = mkdtempSync(join(tmpdir(), 'astro-effect-ui-'));
  const codegen = join(root, '.astro', 'integrations', 'astro-effect-ui');
  mkdirSync(codegen, { recursive: true });
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src/effect-ui.client.ts'), 'export default {};');
  const { renderers } = setUpIn(
    root,
    effectUi({ runtime: { client: './src/effect-ui.client.ts' } }),
  );
  const [renderer] = renderers;
  expect(renderer?.serverEntrypoint).toMatch(/src\/server\.ts$/);
  expect(renderer?.clientEntrypoint).toBe(join(codegen, 'client-entry.mjs'));
  const entry = readFileSync(join(codegen, 'client-entry.mjs'), 'utf8');
  expect(entry).toContain('import { makeClientRenderer } from "');
  expect(entry).toContain(
    `import runtime from ${JSON.stringify(join(root, 'src/effect-ui.client.ts'))};`,
  );
  expect(entry).toContain('const renderer = makeClientRenderer(runtime);');
});

test('runtime diagnostics identify missing and wrong-side paths before bundling', () => {
  const root = mkdtempSync(join(tmpdir(), 'astro-effect-ui-'));
  expect(() => setUpIn(root, effectUi({ runtime: { client: './src/missing.ts' } }))).toThrow(
    'runtime.client',
  );
  expect(() => setUpIn(root, effectUi({ runtime: { server: './src/only.client.ts' } }))).toThrow(
    'client module',
  );
  expect(() => setUpIn(root, effectUi({ runtime: { client: './src/only.server.ts' } }))).toThrow(
    'server module',
  );
});

test('the generated server entry releases the renderer on hot replacement', () => {
  const root = mkdtempSync(join(tmpdir(), 'astro-effect-ui-'));
  const codegen = join(root, '.astro', 'integrations', 'astro-effect-ui');
  mkdirSync(codegen, { recursive: true });
  writeFileSync(join(root, 'runtime.server.ts'), 'export default {};');
  const { renderers } = setUpIn(root, effectUi({ runtime: { server: './runtime.server.ts' } }));
  const entry = join(codegen, 'server-entry.mjs');
  expect(renderers[0]?.serverEntrypoint).toBe(entry);
  expect(readFileSync(entry, 'utf8')).toContain(
    'import.meta.hot.dispose(() => renderer.dispose())',
  );
});
