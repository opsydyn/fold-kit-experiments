// Build only the native fixture in an independent npm consumer with public entry points.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const demo = fileURLToPath(new URL('../', import.meta.url));
const archive = resolve(process.argv[2]);
const digest = createHash('sha512')
  .update(await readFile(archive))
  .digest('base64');
const directory = await mkdtemp(join(tmpdir(), 'zloz-packed-'));
async function qualify() {
  const cwd = join(directory, 'apps/zloz-demo');
  await mkdir(cwd, { recursive: true });
  for (const file of [
    'src/qualification',
    'src/pages/qualification/[scenario].astro',
    'src/layouts/WorkbenchShell.astro',
    'src/editor/theme-preference.ts',
    '../../docs/assets/zloz/final/mark.svg',
  ]) {
    await cp(join(demo, file), join(cwd, file), { recursive: true });
  }
  const dependencies = { '@opsydyn/foldkit-zloz': 'file:' + archive };
  for (const name of [
    'astro',
    'effect',
    '@fontsource-variable/inter',
    '@opsydyn/astro-effect-ui',
  ]) {
    dependencies[name] = JSON.parse(
      await readFile(join(demo, 'node_modules', name, 'package.json'), 'utf8'),
    ).version;
  }
  await writeFile(
    join(cwd, 'package.json'),
    JSON.stringify({ private: true, type: 'module', dependencies }),
  );
  await writeFile(
    join(cwd, 'astro.config.mjs'),
    "import effectUi from '@opsydyn/astro-effect-ui'; export default {integrations:[effectUi()]};",
  );
  execFileSync(
    'npm',
    ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--package-lock'],
    { cwd, stdio: 'inherit' },
  );
  const lock = JSON.parse(await readFile(join(cwd, 'package-lock.json'), 'utf8'));
  const installed = lock.packages['node_modules/@opsydyn/foldkit-zloz'];
  if (installed.integrity !== 'sha512-' + digest)
    throw new Error('Installed core differs from supplied archive');
  console.log(
    JSON.stringify({ version: installed.version, integrity: installed.integrity, dependencies }),
  );
  await cp(join(demo, 'evidence/group-selection.mjs'), join(cwd, 'group-selection.mjs'));
  execFileSync(process.execPath, ['group-selection.mjs'], { cwd, stdio: 'inherit' });
  execFileSync(join(cwd, 'node_modules/.bin/astro'), ['build'], { cwd, stdio: 'inherit' });
  execFileSync(process.execPath, [join(demo, 'evidence/group-drag-frame-browser.mjs')], {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ZLOZ_PACKED_DIST: join(cwd, 'dist') },
  });
}
await qualify().finally(() => rm(directory, { recursive: true, force: true }));
