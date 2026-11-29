import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

import { Schema } from 'effect';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

/** The part of the root manifest that names the pinned Effect UI snapshot, as its text. */
const Manifest = Schema.fromJsonString(
  Schema.Struct({
    workspaces: Schema.Struct({ catalog: Schema.Struct({ '@effect/ui': Schema.String }) }),
  }),
);

/** A declared export, or the names in a re-exported `type { ... }` list. */
const declaration = /^export (?:default )?(?:const (\w+)|(\w+);|type \{([^}]+)\})/gm;

const exported = (path: string) =>
  [...read(path).matchAll(declaration)].flatMap(([, declared, named, list]) =>
    [declared, named, ...(list ?? '').split(',')].flatMap((name) => name?.trim() || []),
  );

test('the README names everything this package forwards', () => {
  const readme = read('../../README.md');
  const names = ['../../src/index.ts', '../../src/component.ts', '../../src/runtime.ts'].flatMap(
    exported,
  );
  // The pattern found the API: a refactor that hides exports from it should fail here.
  expect(names).toEqual(
    expect.arrayContaining([
      'EffectUiOptions',
      'effectUi',
      'IslandProps',
      'astroComponent',
      'defineIslands',
      'ClientRuntime',
      'AnyServerRuntime',
    ]),
  );
  expect(names.filter((name) => !readme.includes(`\`${name}`))).toEqual([]);
});

test('the README installs the Effect UI snapshot the workspace pins', () => {
  const pin = Schema.decodeUnknownSync(Manifest)(read('../../../../package.json')).workspaces
    .catalog['@effect/ui'];
  expect(pin).toMatch(/^https:\/\/pkg\.pr\.new\/Effect-TS\/ui\/@effect\/ui@[a-f0-9]+$/);
  expect(read('../../README.md')).toContain(pin);
});
