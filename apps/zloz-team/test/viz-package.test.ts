import { expect, test } from 'bun:test';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { Schema } from 'effect';

import rootManifest from '../../../package.json';

const exec = promisify(execFile);
const appDirectory = fileURLToPath(new URL('..', import.meta.url));
const maxBuffer = 5 * 1024 * 1024;
const compiler = path.join(appDirectory, 'node_modules/.bin/tsc');
const root = fileURLToPath(new URL('../../../', import.meta.url));
const viz = '@opsydyn/foldkit-viz';
const core = '@opsydyn/foldkit-zloz';
const PackageVersion = Schema.Struct({ version: Schema.String });
const versionAt = async (directory: string, name: string) =>
  Schema.decodeUnknownSync(Schema.fromJsonString(PackageVersion))(
    await readFile(path.join(directory, 'node_modules', name, 'package.json'), 'utf8'),
  ).version;

/**
 * Packs a workspace package as npm would publish it. The app builds against the workspace
 * until the packages are released on `effect/ui`, so the archive under test is its build.
 */
async function pack(directory: string, name: string) {
  const cwd = path.join(root, 'packages', name);
  const { version } = Schema.decodeUnknownSync(Schema.fromJsonString(PackageVersion))(
    await readFile(path.join(cwd, 'package.json'), 'utf8'),
  );
  await exec('npm', ['pack', '--ignore-scripts', '--pack-destination', directory], {
    cwd,
    maxBuffer,
  });
  return path.join(directory, `opsydyn-${name}-${version}.tgz`);
}

async function verifyPackedPackage(directory: string, name: string) {
  expect(await versionAt(directory, name)).toBe(await versionAt(appDirectory, name));
}
async function qualify(directory: string, fixture: 'headless' | 'host', expected: string) {
  await copyFile(
    fileURLToPath(new URL(`./fixtures/viz/${fixture}.mts`, import.meta.url)),
    path.join(directory, 'consumer.mts'),
  );
  for (const resolution of ['Bundler', 'NodeNext'])
    await exec(
      compiler,
      [
        '--noEmit',
        '--strict',
        '--exactOptionalPropertyTypes',
        '--skipLibCheck',
        '--target',
        'ES2022',
        '--lib',
        'ES2022,DOM',
        '--moduleResolution',
        resolution,
        '--module',
        resolution === 'Bundler' ? 'ESNext' : 'NodeNext',
        'consumer.mts',
      ],
      { cwd: directory, maxBuffer },
    );
  // Keep imports external so Node and Bun exercise installed exports, not a bundled workspace copy.
  await exec(
    'bun',
    ['build', '--no-bundle', '--target=node', '--outfile=consumer.mjs', 'consumer.mts'],
    { cwd: directory, maxBuffer },
  );
  for (const runtime of ['node', 'bun']) {
    const result = await exec(runtime, ['consumer.mjs'], { cwd: directory, maxBuffer });
    expect(result.stdout.trim()).toBe(expected);
  }
}

test('packed Viz root and orbit entries typecheck and run without FoldKit/Effect peers on Node and Bun', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'zloz-viz-headless-'));
  // oxlint-disable-next-line linteffect/no-try-catch -- Reclaim only the owned temporary consumer after native verification succeeds or fails.
  try {
    await writeFile(
      path.join(directory, 'package.json'),
      JSON.stringify({ private: true, type: 'module' }),
    );
    const archive = await pack(directory, 'foldkit-viz');
    await exec('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', archive], {
      cwd: directory,
      maxBuffer,
    });
    for (const peer of ['foldkit', 'effect', '@effect/platform-browser'])
      expect(existsSync(path.join(directory, 'node_modules', peer))).toBe(false);
    await qualify(directory, 'headless', 'headless-orbit-ok');
    await verifyPackedPackage(directory, viz);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}, 120_000);

test('packed Viz and Zloz share the pinned Effect UI host with independent SVG definitions', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'zloz-viz-host-'));
  // oxlint-disable-next-line linteffect/no-try-catch -- Reclaim only the owned temporary consumer after native verification succeeds or fails.
  try {
    await writeFile(
      path.join(directory, 'package.json'),
      JSON.stringify({ private: true, type: 'module' }),
    );
    await exec(
      'npm',
      [
        'install',
        '--ignore-scripts',
        '--no-audit',
        '--no-fund',
        await pack(directory, 'foldkit-viz'),
        await pack(directory, 'foldkit-zloz'),
        `effect@${rootManifest.workspaces.catalog.effect}`,
      ],
      { cwd: directory, maxBuffer },
    );
    expect(existsSync(path.join(directory, 'node_modules', 'foldkit'))).toBe(false);
    expect(await versionAt(directory, 'effect')).toBe(rootManifest.workspaces.catalog.effect);
    await verifyPackedPackage(directory, viz);
    await verifyPackedPackage(directory, core);
    const installed = await exec('npm', ['ls', '--all', '--parseable', 'effect'], {
      cwd: directory,
      maxBuffer,
    });
    for (const name of ['effect'])
      expect(
        installed.stdout
          .trim()
          .split('\n')
          .filter((entry) => entry.endsWith(`/node_modules/${name}`)).length,
      ).toBe(1);
    await qualify(directory, 'host', 'packed-zloz-orbit-host-ok');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}, 120_000);
