import manifest from '../package.json';

const distribution = {
  name: manifest.name,
  version: manifest.version,
  private: true,
  description: 'Standalone Astro integration for Effect UI HTML components.',
  license: 'MIT',
  type: 'module',
  exports: {
    '.': { types: './index.d.mts', import: './index.mjs' },
    './component': { types: './component.d.mts', import: './component.mjs' },
    './runtime': { types: './runtime.d.mts', import: './runtime.mjs' },
  },
  // The app authors its components with Effect UI, so it chooses the copy. Effect UI has
  // no npm releases yet, only snapshots installed by URL, which no range can name.
  peerDependencies: { '@effect/ui': '*', astro: '>=5.0.0 <8', effect: '~4.1.0' },
  engines: { node: '>=22.0.0' },
};
await Bun.write(
  new URL('../dist/package.json', import.meta.url),
  JSON.stringify(distribution, null, 2) + '\n',
);
