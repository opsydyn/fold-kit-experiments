// Build both packages first. Check the renderer from npm with the packed forwarder
// (--registry-renderer), then the released pair (--registry). Both skip overrides.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import workspace from '../package.json' with { type: 'json' };

const repo = resolve(import.meta.dir, '..');
const wrapper = join(repo, 'packages', 'astro-foldkit');
const renderer = join(repo, 'packages', 'astro-effect-ui', 'dist');
const fixture = join(wrapper, 'test', 'compat', 'fixture');
// The renderer's own pages, laid over the forwarding package's: slots and a runtime module.
const rendererFixture = join(repo, 'packages', 'astro-effect-ui', 'test', 'compat', 'fixture');
// A component library with Effect as a peer, installed as its own package.
const library = join(repo, 'packages', 'astro-effect-ui', 'test', 'compat', 'library');
const browser = process.env.ASTRO_COMPAT_BROWSER;
const releasedPair = process.argv[2] === '--registry';
const registry = releasedPair || process.argv[2] === '--registry-renderer';
const majors = process.argv.slice(registry ? 3 : 2);
if (majors.length === 0) majors.push('5', '6', '7');
if (majors.some((major) => !['5', '6', '7'].includes(major)))
  throw new Error('Expected Astro major versions 5, 6, or 7.');

const run = (command: string, args: readonly string[], cwd: string) => {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', env: process.env });
  if (result.error)
    throw new Error(`Could not start ${command} in ${cwd}`, { cause: result.error });
  if (result.status !== 0)
    throw new Error(
      `${command} ${args.join(' ')} failed:\n${result.stdout ?? ''}${result.stderr ?? ''}`,
    );
  return result.stdout;
};

const pack = (directory: string, work: string, name: string) => {
  run('bun', ['pm', 'pack', '--destination', work], directory);
  const archive = readdirSync(work).find(
    (file) => file.startsWith(`opsydyn-${name}-`) && file.endsWith('.tgz'),
  );
  if (!archive) throw new Error(`Missing package archive for ${name}.`);
  return `file:${join(work, archive)}`;
};

type Manifest = Readonly<{
  name: string;
  version: string;
  exports: object;
  peerDependencies: object;
  dependencies?: Readonly<Record<string, string>>;
}>;
const manifest = (path: string): Promise<Manifest> => Bun.file(join(path, 'package.json')).json();

// The staged renderer and a prior release can share a version while shipping different code.
// Compare the executable modules, declarations and public contract, allowing release metadata
// (private, repository, publishConfig) to differ.
async function verifyInstall(site: string, source: string, subdirectory = '') {
  const expected = await manifest(source);
  const installed = join(site, 'node_modules', expected.name);
  const actual = await manifest(installed);
  const label = `${expected.name}@${expected.version}`;
  for (const key of ['name', 'version', 'exports', 'peerDependencies', 'dependencies'] as const) {
    assert.deepEqual(actual[key], expected[key], `${label} has different ${key}.`);
  }
  const modules = (dir: string) =>
    readdirSync(dir)
      .filter((file) => /\.(mjs|d\.mts)$/.test(file))
      .sort();
  const built = join(source, subdirectory);
  const resolved = join(installed, subdirectory);
  const files = modules(built);
  assert(files.length > 0, `Build ${label} before qualification.`);
  assert.deepEqual(modules(resolved), files, `${label} has different modules from the build.`);
  for (const file of files) {
    assert(
      readFileSync(join(resolved, file)).equals(readFileSync(join(built, file))),
      `${label} ${file} differs from the build.`,
    );
  }
  return actual;
}

function checkTemplates(site: string) {
  writeFileSync(
    join(site, 'tsconfig.json'),
    JSON.stringify({
      extends: 'astro/tsconfigs/strict',
      include: ['.astro/types.d.ts', 'src/env.d.ts', 'src/contract-*.astro'],
    }),
  );
  const imports = `---
import Counter from './apps/counter/island';
import Card from './apps/card/island';
---`;
  const check = ['node_modules/.bin/astro', 'check'];
  writeFileSync(
    join(site, 'src/contract-valid.astro'),
    `${imports}
<Counter client:interaction={{ hover: true, preload: 'visible' }} start={1} />
<Counter client:only="astro-effect-ui" start={2} />
<Card title="Example"><span slot="footer">Footer</span></Card>`,
  );
  run('bun', check, site);
  const invalid = {
    missing: '<Counter />',
    wrong: '<Card title={42} />',
    directive: '<Counter start={1} client:interaction={{ preload: "never" }} />',
  };
  for (const [name, example] of Object.entries(invalid)) {
    writeFileSync(join(site, `src/contract-${name}.astro`), `${imports}\n${example}`);
  }
  const result = spawnSync('bun', check, {
    cwd: site,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  });
  const diagnostics = result.stdout + result.stderr;
  assert.equal(result.status, 1, diagnostics);
  for (const name of Object.keys(invalid)) {
    const file = `contract-${name}.astro`;
    assert(diagnostics.includes(file), diagnostics);
    rmSync(join(site, 'src', file));
  }
}

async function qualify() {
  const work = mkdtempSync(
    join(process.env.ASTRO_COMPAT_DIR ?? tmpdir(), 'astro-effect-ui-compat-'),
  );
  const catalog = workspace.workspaces.catalog;
  let failed = false;

  // oxlint-disable-next-line linteffect/no-try-catch -- Keep each install isolated and reclaim its scratch space on failure.
  try {
    const adapterSpec = releasedPair
      ? (await manifest(wrapper)).version
      : pack(wrapper, work, 'astro-foldkit');
    const rendererSpec = registry
      ? (await manifest(renderer)).version
      : pack(renderer, work, 'astro-effect-ui');
    for (const major of majors) {
      const site = join(work, `astro-${major}`);
      // oxlint-disable-next-line linteffect/no-try-catch -- Report each supported consumer independently and reclaim its install.
      try {
        cpSync(fixture, site, { recursive: true });
        cpSync(rendererFixture, site, { recursive: true });
        writeFileSync(
          join(site, 'package.json'),
          JSON.stringify({
            name: 'astro-effect-ui-consumer',
            private: true,
            type: 'module',
            // Bun resolves the forwarder's exact dependency separately from a file: tarball.
            // Keep the local pair together. The registry check exercises normal resolution.
            overrides: registry ? undefined : { '@opsydyn/astro-effect-ui': rendererSpec },
            devDependencies: {
              '@astrojs/check': catalog['@astrojs/check'],
              typescript: catalog.typescript,
              playwright: browser ? catalog.playwright : undefined,
            },
            dependencies: {
              astro: major === '7' ? catalog.astro : `^${major}.0.0`,
              '@opsydyn/astro-foldkit': adapterSpec,
              '@opsydyn/astro-effect-ui': rendererSpec,
              effect: catalog.effect,
              'compat-effect-ui-library': `file:${library}`,
            },
          }),
        );
        // The pages that use the library are written here: the fixture is typechecked in
        // the workspace, where the library is not installed.
        mkdirSync(join(site, 'src', 'apps', 'library'), { recursive: true });
        writeFileSync(
          join(site, 'src', 'apps', 'library', 'island.ts'),
          `import { astroComponent } from '@opsydyn/astro-effect-ui/component';
import { LibraryNote } from 'compat-effect-ui-library';

export default astroComponent(LibraryNote);
`,
        );
        writeFileSync(
          join(site, 'src', 'pages', 'library.astro'),
          `---
import { LibraryHtml } from 'compat-effect-ui-library';
import { Html } from 'effect/ui/html';

import Note from '../apps/library/island';
---

<p id="one-effect">one-effect:{String(Html === LibraryHtml)}</p>
<Note client:load text="From the library" />
`,
        );
        run(
          'bun',
          registry
            ? ['install', '--ignore-scripts']
            : ['install', '--ignore-scripts', '--prefer-offline'],
          site,
        );
        const direct = await verifyInstall(site, renderer);
        const forwarded = await verifyInstall(site, wrapper, 'dist');
        assert.equal(forwarded.dependencies?.[direct.name], direct.version);
        const lock = readFileSync(join(site, 'bun.lock'), 'utf8');
        assert(!lock.includes('"foldkit":'), 'Consumer lockfile resolves a FoldKit runtime.');
        run(
          'node',
          [
            '--input-type=module',
            '-e',
            `
          import assert from 'node:assert/strict';
          import forwarded from '@opsydyn/astro-foldkit';
          import direct from '@opsydyn/astro-effect-ui';
          import { astroComponent as a } from '@opsydyn/astro-foldkit/component';
          import { astroComponent as b } from '@opsydyn/astro-effect-ui/component';
          import { defineIslands as c } from '@opsydyn/astro-foldkit/runtime';
          import { defineIslands as d } from '@opsydyn/astro-effect-ui/runtime';
          assert.equal(forwarded, direct);
          assert.equal(a, b);
          assert.equal(c, d);
          const integration = forwarded();
          assert.equal(integration.name, 'astro-effect-ui');
          const updates = [];
          await integration.hooks['astro:config:setup']({
            addRenderer() {},
            addClientDirective() {},
            updateConfig: (config) => updates.push(config),
          });
          for (const name of ['@opsydyn/astro-effect-ui', '@opsydyn/astro-foldkit']) {
            assert.ok(updates.some(({ vite }) => vite?.optimizeDeps?.exclude?.includes(name)),
              'The installed integration does not exclude ' + name + ' from Vite prebundling.');
          }
        `,
          ],
          site,
        );
        const types = 'consumer.mts';
        writeFileSync(
          join(site, types),
          `import effectUi, { type EffectUiOptions } from '@opsydyn/astro-foldkit';
import { astroComponent, type IslandProps } from '@opsydyn/astro-foldkit/component';
import direct from '@opsydyn/astro-effect-ui';
import { defineIslands, type ClientRuntime } from '@opsydyn/astro-effect-ui/runtime';
import { defineIslands as forwardedIslands, type ServerRuntime } from '@opsydyn/astro-foldkit/runtime';
const options: EffectUiOptions = { interaction: false };
const props: IslandProps = { start: 7 };
const compatible: typeof direct = effectUi;
const runtime: ClientRuntime = defineIslands().clientRuntime({});
const sameIslands: typeof defineIslands = forwardedIslands;
const server: ServerRuntime = forwardedIslands().serverRuntime({ budget: '200 millis' });
void [compatible(options), direct({ runtime: { client: './src/client.ts' } }), astroComponent, props, runtime, sameIslands, server];
`,
        );
        run(
          'node',
          [
            join(wrapper, 'node_modules', 'typescript', 'bin', 'tsc'),
            '--module',
            'NodeNext',
            '--moduleResolution',
            'NodeNext',
            '--noEmit',
            '--strict',
            '--skipLibCheck',
            types,
          ],
          site,
        );
        checkTemplates(site);
        // Run Astro with the workspace's Bun. Node still checks the published ESM
        // imports and declarations independently of the site build.
        run('bun', ['node_modules/.bin/astro', 'build'], site);
        const island = readFileSync(join(site, 'dist', 'index.html'), 'utf8');
        const staticPage = readFileSync(join(site, 'dist', 'static', 'index.html'), 'utf8');
        assert(island.includes('Count: 3'), 'Interactive SSR markup is missing.');
        assert(island.includes('<astro-island'), 'Interactive island is missing.');
        assert(island.includes('data-effect-ui-state'), 'Effect UI state is missing.');
        assert(staticPage.includes('Count: 7'), 'Static SSR markup is missing.');
        assert(!staticPage.includes('<astro-island'), 'Static page has an interactive island.');
        // The renderer reads prerendering from Astro's render context, which is not
        // public. A build is prerendered, so its islands must say their data may be stale.
        assert(island.includes('"~static":true'), 'A prerendered island is not marked static.');

        const slots = readFileSync(join(site, 'dist', 'slots', 'index.html'), 'utf8');
        for (const title of ['Empty hydrated', 'Empty static']) {
          assert(
            slots.includes(`<h2>${title}</h2>`),
            `${title} card with no slot content is missing.`,
          );
        }
        // Astro 5 and 6 keep the white space around a slot's content.
        assert(
          /<astro-slot>\s*<p>Body from Astro<\/p>/.test(slots),
          'The default slot is missing from its island.',
        );
        assert(
          slots.includes('<astro-slot name="footer"><small>Foot</small></astro-slot>'),
          'A named slot is missing from its island.',
        );
        // Astro adds a template for a slot it could not find in the renderer's markup.
        assert(!slots.includes('<template data-astro-template'), 'Astro did not find a slot.');
        assert(/<astro-slot>\s*<astro-island[^>]*>/.test(slots), 'A nested island is missing.');
        assert(slots.includes('Count: 5'), 'A nested island was not rendered.');
        assert(slots.includes('<h2>Static</h2><!--'), 'The static card is missing.');
        assert(slots.includes('<p>Static body</p>'), 'The static slot content is missing.');
        assert(
          !/<astro-slot>\s*<p>Static body/.test(slots) && !slots.includes('<astro-static-slot'),
          'A static slot kept its wrapper.',
        );

        // Effect UI lives inside `effect`. A library that loaded its own copy would hold
        // other service keys than the renderer's, and its components would render nothing.
        const libraryPage = readFileSync(join(site, 'dist', 'library', 'index.html'), 'utf8');
        assert(
          libraryPage.includes('one-effect:true'),
          'The app and a component library loaded different copies of Effect.',
        );
        assert(
          /<p data-library="note"[^>]*>From the library<\/p>/.test(libraryPage),
          "A library's component was not rendered.",
        );
        assert(
          !existsSync(join(site, 'node_modules', 'compat-effect-ui-library', 'node_modules')),
          'The library installed its own dependencies.',
        );

        const greeter = readFileSync(join(site, 'dist', 'runtime', 'index.html'), 'utf8');
        assert(greeter.includes('Greeting pending'), 'The runtime page was not rendered.');
        assert(
          existsSync(join(site, 'server-runtime.txt')),
          'The server runtime module was not used.',
        );
        const assets = join(site, 'dist', '_astro');
        const scripts = readdirSync(assets).filter((file) => file.endsWith('.js'));
        assert(
          scripts.some((file) =>
            readFileSync(join(assets, file), 'utf8').includes('Compat fallback'),
          ),
          'The client runtime module was not bundled.',
        );
        if (browser) process.stdout.write(run('node', ['browser.mjs'], site));
        const source = releasedPair
          ? 'registry'
          : registry
            ? 'registry renderer and packed forwarder'
            : 'packed';
        console.log(
          `Astro ${major}: ${source} imports, SSR and deferred hydration markup passed, with slots and runtime modules.`,
        );
      } catch (error) {
        failed = true;
        console.error(`Astro ${major}: ${String(error)}`);
      } finally {
        rmSync(site, { recursive: true, force: true });
      }
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  return failed ? 1 : 0;
}

process.exitCode = await qualify();
