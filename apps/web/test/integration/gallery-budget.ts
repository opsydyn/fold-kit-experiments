// Run after the Cloudflare build. Count static dependencies once per cold island.
// Exclude dynamic imports and the common page shell. Browser timings are separate.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

export function checkGalleryBudget(dir: string) {
  const html = readFileSync(join(dir, 'charts/index.html'), 'utf8');
  const scan = new Bun.Transpiler({ loader: 'js' });
  const origin = 'https://gallery.invalid';
  const hints = html.match(/data-bar-imports="([^"]+)"/)?.[1]?.split(' ');
  assert(hints?.length && !hints.includes('pending'), 'Gallery is missing static import hints');
  const pageBytes = gzipSync(html).length;
  for (const label of ['Monthly figures', 'Revenue growth', 'Endpoint latency']) {
    const island = html
      .split('<astro-island ')
      .slice(1)
      .find((part) => part.includes('aria-label="' + label + ': arrow keys'));
    assert(island, label);
    const roots = [...island.split('>')[0].matchAll(/(?:component|renderer)-url="([^"]+)"/g)];
    assert.equal(roots.length, 2);
    const graph = new Map<string, number>();
    function visit(url: URL) {
      assert.equal(url.origin, origin);
      if (graph.has(url.href)) return;
      const js = readFileSync(join(dir, url.pathname), 'utf8');
      graph.set(url.href, gzipSync(js).length);
      for (const edge of scan.scanImports(js))
        if (edge.kind === 'import-statement') visit(new URL(edge.path, url));
    }
    for (const [, entry] of roots) visit(new URL(entry, origin));
    const bytes = [...graph.values()].reduce((total, n) => total + n, 0);
    const expected = [...graph.keys()].filter(
      (url) => !roots.some(([, entry]) => new URL(entry, origin).href === url),
    );
    assert.deepEqual(
      hints.map((file) => new URL(file, new URL(roots[0][1], origin)).href).sort(),
      expected.sort(),
    );
    assert(island.includes('<table'), label + ' must retain a server-rendered table');
    assert(bytes <= 120000 && graph.size <= 12, 'Fixed chart loaded too much JavaScript');
  }
  assert(pageBytes <= 215000, 'Gallery markup exceeded the gzip budget');
}
