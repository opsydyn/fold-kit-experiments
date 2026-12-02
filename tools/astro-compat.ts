// Build and import the two packed Astro packages in isolated consumer projects.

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
const majors = process.argv.slice(2);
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
};

const pack = (directory: string, work: string, name: string) => {
  run('bun', ['pm', 'pack', '--destination', work], directory);
  const archive = readdirSync(work).find(
    (file) => file.startsWith(`opsydyn-${name}-`) && file.endsWith('.tgz'),
  );
  if (!archive) throw new Error(`Missing package archive for ${name}.`);
  return `file:${join(work, archive)}`;
};

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function qualify() {
  const work = mkdtempSync(
    join(process.env.ASTRO_COMPAT_DIR ?? tmpdir(), 'astro-effect-ui-compat-'),
  );
  const catalog = workspace.workspaces.catalog;
  let failed = false;

  // oxlint-disable-next-line linteffect/no-try-catch -- Keep each install isolated and reclaim its scratch space on failure.
  try {
    const adapterArchive = pack(wrapper, work, 'astro-foldkit');
    const rendererArchive = pack(renderer, work, 'astro-effect-ui');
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
            overrides: { '@opsydyn/astro-effect-ui': rendererArchive },
            dependencies: {
              astro: major === '7' ? catalog.astro : `^${major}.0.0`,
              '@opsydyn/astro-foldkit': adapterArchive,
              '@opsydyn/astro-effect-ui': rendererArchive,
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
        run('bun', ['install', '--ignore-scripts', '--prefer-offline'], site);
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
          import fs from 'node:fs';
          const installed = (name) => JSON.parse(fs.readFileSync('node_modules/@opsydyn/' + name + '/package.json', 'utf8'));
          assert.equal(installed('astro-foldkit').dependencies['@opsydyn/astro-effect-ui'], installed('astro-effect-ui').version);
          assert.equal(forwarded().name, 'astro-effect-ui');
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
        console.log(
          `Astro ${major}: packed imports, SSR and deferred hydration markup passed, with slots and runtime modules.`,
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

process.exitCode = qualify();
