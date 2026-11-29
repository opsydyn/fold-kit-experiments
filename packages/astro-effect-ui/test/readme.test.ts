import { readFileSync } from 'node:fs';

import { Schema } from 'effect';
import { expect, test } from 'vitest';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

/** The package's entry points, as `tools/stage-package.ts` exports them. */
const entryPoints = ['../src/index.ts', '../src/component.ts', '../src/runtime.ts'];

/** The part of the root manifest that names the pinned Effect UI snapshot, as its text. */
const Manifest = Schema.fromJsonString(
  Schema.Struct({
    workspaces: Schema.Struct({ catalog: Schema.Record(Schema.String, Schema.String) }),
  }),
);

const declaration = /^export (?:default )?(?:function|class|const|type) (\w+)/gm;

const exported = (path: string) => [...read(path).matchAll(declaration)].map(([, name]) => name);

/** What the public API has besides its exports: options, fields and what reaches the page. */
const named = [
  'interaction',
  'runtime.server',
  'runtime.client',
  'hover',
  'preload',
  'layer',
  'budget',
  'fallback',
  'onError',
  'client:interaction',
  'client:only="astro-effect-ui"',
  'effect-ui:error',
  'astro:hydration-error',
  'data-effect-ui-failed',
  'data-effect-ui-root',
  'data-effect-ui-state',
  'astro-effect-ui.render',
  'astro-effect-ui.activate',
];

test('the README names every export of the three entry points', () => {
  const readme = read('../README.md');
  const names = entryPoints.flatMap(exported);
  // The pattern found the API: a refactor that hides exports from it should fail here.
  expect(names).toContain('effectUi');
  expect(names).toContain('astroComponent');
  expect(names).toContain('defineIslands');
  expect(names.filter((name) => !readme.includes(`\`${name}`))).toEqual([]);
});

test('the README names each option, field, event, attribute and span', () => {
  const readme = read('../README.md');
  expect(named.filter((name) => !readme.includes(name))).toEqual([]);
});

test('both Astro READMEs install the Effect UI snapshot the workspace pins', () => {
  const pin = Schema.decodeUnknownSync(Manifest)(read('../../../package.json')).workspaces.catalog[
    '@effect/ui'
  ];
  expect(pin).toMatch(/^https:\/\/pkg\.pr\.new\/Effect-TS\/ui\/@effect\/ui@[a-f0-9]+$/);
  for (const readme of ['../README.md', '../../astro-foldkit/README.md']) {
    expect(read(readme), readme).toContain(pin);
  }
});
