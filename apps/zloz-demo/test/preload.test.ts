import { expect, test } from 'vitest';

import { editorHints } from '../tools/editor-hints';
const graph = new Map([
  ['_astro/editor.js', ['_astro/shared.js', '_astro/style.css']],
  ['_astro/renderer.js', ['_astro/shared.js']],
  ['_astro/shared.js', ['_astro/editor.js']],
  ['_astro/layout.js', []],
]);
test('resolves the static editor closure once across cycles and preserves the asset prefix', () => {
  const base = 'https://assets.example/site/_astro/';
  const tag =
    '<astro-island component-url="' + base + 'editor.js" renderer-url="' + base + 'renderer.js">';
  expect(editorHints(tag, graph)).toEqual(
    ['editor', 'renderer', 'shared'].map((name) => base + name + '.js'),
  );
});
test('never guesses hints from missing or unrelated entries', () => {
  expect(editorHints('<astro-island component-url="/_astro/editor.js">', graph)).toEqual([]);
  expect(
    editorHints(
      '<astro-island component-url="/_astro/editor.js" renderer-url="/unknown.js">',
      graph,
    ),
  ).toEqual([]);
});
