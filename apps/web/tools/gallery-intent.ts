import { readFile, writeFile } from 'node:fs/promises';
import { posix } from 'node:path';

import type { AstroIntegration } from 'astro';

// Start from the two modules Astro imports. Only follow static Rollup edges.
// All hints are relative to Astro's actual entry, including a CDN or base path.
export function dependencies(
  entries: readonly string[],
  graph: ReadonlyMap<string, readonly string[]>,
) {
  const seen = new Set(entries);
  const visit = (file: string) => {
    for (const child of graph.get(file) ?? []) {
      if (seen.has(child) || !graph.has(child)) continue;
      seen.add(child);
      visit(child);
    }
  };
  entries.forEach(visit);
  return [...seen]
    .filter((file) => !entries.includes(file))
    .map((file) => posix.relative(posix.dirname(entries[0]), file));
}

export function galleryIntent(): AstroIntegration {
  const graph = new Map<string, readonly string[]>();
  return {
    name: 'gallery-intent',
    hooks: {
      'astro:config:setup': ({ updateConfig }) => {
        updateConfig({
          vite: {
            plugins: [
              {
                name: 'gallery-static-imports',
                generateBundle(_, bundle) {
                  for (const chunk of Object.values(bundle))
                    if (chunk.type === 'chunk') graph.set(chunk.fileName, chunk.imports);
                },
              },
            ],
          },
        });
      },
      'astro:build:generated': async ({ dir }) => {
        const page = new URL('charts/index.html', dir);
        const html = await readFile(page, 'utf8');
        const tag =
          html
            .split('<astro-island ')
            .slice(1)
            .find((part) => part.includes('data-active-bar'))
            ?.split('>')[0] ?? '';
        const entries = [...tag.matchAll(/(?:component|renderer)-url="([^"]+)"/g)]
          .map(([, url]) => {
            const path = new URL(url, 'https://gallery.invalid').pathname;
            return [...graph.keys()].find((file) => path.endsWith('/' + file));
          })
          .filter((file): file is string => file !== undefined);
        if (entries.length !== 2) return;
        const files = dependencies(entries, graph);
        if (!files.length || files.some((file) => !/^[a-zA-Z0-9_./-]+$/.test(file))) return;
        await writeFile(
          page,
          html.replace('data-bar-imports="pending"', `data-bar-imports="${files.join(' ')}"`),
        );
      },
    },
  };
}
