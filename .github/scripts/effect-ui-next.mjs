import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

import {
  installFromRegistry,
  registryRequest,
  verifyPublished,
  waitForPublication,
} from './zloz-release-train.mjs';

const astroOnly = process.env.PUBLISH_SET === 'astro-ui-next';
const zlozOnly = process.env.PUBLISH_SET === 'zloz-ui-next';
const version = zlozOnly ? '1.0.0-next.7' : astroOnly ? '1.0.0-next.8' : '1.0.0-next.6';
// Allow retries of this pair without letting the old full train rewind Astro tags.
const allowedAstroTags = astroOnly ? ['1.0.0-next.7', version] : [undefined, version];
// The Zloz-only train keeps the published simulation dependency used by next.6.
const viz = '@opsydyn/foldkit-viz';
const vizVersion = '1.0.0-next.6';
const renderer = '@opsydyn/astro-effect-ui';
// Run 46079781017 published the renderer before npm's tag listing converged.
const firstPublication = {
  product: 'a82a94d6bb445d866470125ee5f306ec8fc9f63f',
  controller: '46c0084654feecb51267ad1f7fc056d2f02f5fd2',
  integrity:
    'sha512-H0b6+OMU3CzLUcdrc1+TlwlvB7jPCU/VzGfKkyi5Soe3QgAMOc5ZBDWXc95C+eK6BykO8MCOR4bUVGZf6BaVzQ==',
};
// Each package follows its internal dependencies. Keep the new registry identity first.
const components = [
  'astro-effect-ui',
  'astro-foldkit',
  'effect-three',
  'effect-three-foldkit',
  'effect-three-rapier',
  'effect-three-troika',
  'foldkit-viz',
  'foldkit-zloz',
  'foldkit-zloz-elk',
  'foldkit-zloz-force',
  'foldkit-zloz-mermaid',
];
const selected = zlozOnly
  ? ['foldkit-zloz', 'foldkit-zloz-elk', 'foldkit-zloz-force', 'foldkit-zloz-mermaid']
  : astroOnly
    ? ['astro-effect-ui', 'astro-foldkit']
    : components;
const names = new Set(selected.map((component) => `@opsydyn/${component}`));
const repository = 'https://github.com/opsydyn/fold-kit-experiments';
const registry = 'https://registry.npmjs.org';
const packageUrl = (name) => `${registry}/${encodeURIComponent(name)}`;
const releaseUrl = (name) => `${packageUrl(name)}/${version}`;
const tagsUrl = (name) => `${registry}/-/package/${encodeURIComponent(name)}/dist-tags`;
const wait = (milliseconds) => new Promise((done) => setTimeout(done, milliseconds));
const command = (file, args, cwd) => execFileSync(file, args, { cwd, stdio: 'inherit' });
const quiet = (file, args, cwd) => execFileSync(file, args, { cwd, encoding: 'utf8' });
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');

function verifyCandidate(manifest, component, seen) {
  assert.equal(manifest.name, `@opsydyn/${component}`);
  assert.equal(manifest.version, version);
  assert.notEqual(manifest.private, true);
  for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const [name, spec] of Object.entries(manifest[field] ?? {})) {
      assert(
        !/^(workspace:|catalog:|file:|link:)/.test(spec),
        `${manifest.name} has a local ${field} entry`,
      );
      assert(!/^(@foldkit\/|foldkit$)/.test(name), `${manifest.name} declares FoldKit`);
      if (names.has(name)) {
        assert.equal(spec, version, `${manifest.name} requires an exact release peer for ${name}`);
        assert(seen.has(name), `${name} must publish before ${manifest.name}`);
      }
    }
  }
  if (zlozOnly && component === 'foldkit-zloz-force') {
    assert.equal(manifest.dependencies[viz], vizVersion);
  }
  if (component === 'astro-effect-ui') {
    // The app writes its components with Effect UI, so it chooses the copy: the
    // renderer declares a peer and pins nothing (docs/adr/0131). Effect UI is part of
    // `effect`, so that is the one peer, held to a minor while the UI is unstable.
    assert.equal(manifest.dependencies?.effect, undefined);
    assert.equal(manifest.peerDependencies.effect, '~4.2.0');
    assert.equal(manifest.peerDependencies['@effect/ui'], undefined);
    assert.equal(manifest.publishConfig.tag, undefined);
  }
  seen.add(manifest.name);
}

async function installConsumer(directory, candidates, catalog, local) {
  mkdirSync(directory, { recursive: true });
  const dependencies = {
    astro: zlozOnly ? undefined : catalog.astro,
    effect: catalog.effect,
    three: astroOnly || zlozOnly ? undefined : catalog.three,
  };
  for (const { manifest, archive } of candidates) {
    dependencies[manifest.name] = local ? `file:${archive}` : version;
  }
  writeJson(join(directory, 'package.json'), { private: true, type: 'module', dependencies });
  const flags = ['--strict-peer-deps', '--ignore-scripts', '--no-fund', '--no-audit'];
  const resolveLock = ['install', '--package-lock-only', ...flags];
  if (local) command('npm', resolveLock, directory);
  else {
    await installFromRegistry('Effect UI next consumer', () =>
      spawnSync('npm', [...resolveLock, '--prefer-online'], { cwd: directory, encoding: 'utf8' }),
    );
  }
  command('npm', ['ci', ...flags], directory);
  const { packages } = readJson(join(directory, 'package-lock.json'));
  assert(
    !Object.keys(packages).some((key) => /(?:^|\/)node_modules\/(?:foldkit$|@foldkit\/)/.test(key)),
  );
  for (const { manifest, integrity } of candidates) {
    const installed = packages[`node_modules/${manifest.name}`];
    assert.equal(installed.version, version);
    assert.equal(installed.integrity, integrity, `Integrity mismatch for ${manifest.name}`);
    if (!local) assert.equal(new URL(installed.resolved).origin, registry);
  }
  command(
    'node',
    [
      '--input-type=module',
      '-e',
      `import assert from 'node:assert/strict';
     if (!${zlozOnly}) {
       const astro = await import('@opsydyn/astro-effect-ui');
       const forwarded = await import('@opsydyn/astro-foldkit');
       assert.equal(astro.default, forwarded.default);
     }
     for (const name of ${JSON.stringify([...names])}) assert(Object.keys(await import(name)).length > 0, name);
     if (!${astroOnly}) await assert.rejects(import('@opsydyn/foldkit-zloz/foldkit'), {code:'ERR_PACKAGE_PATH_NOT_EXPORTED'});`,
    ],
    directory,
  );
}

async function prepare(sourceSha, directory) {
  assert.match(sourceSha, /^[a-f0-9]{40}$/);
  mkdirSync(directory, { recursive: true });
  const source = join(directory, 'source');
  mkdirSync(source);
  const sourceArchive = join(directory, 'source.tar');
  command('git', ['archive', '-o', sourceArchive, sourceSha]);
  command('tar', ['-xf', sourceArchive, '-C', source]);
  const archives = join(directory, 'archives');
  mkdirSync(archives);
  const catalog = readJson(join(source, 'package.json')).workspaces.catalog;
  // Effect UI ships inside `effect`: an exact release, and no separate UI package.
  assert.match(catalog.effect, /^4\.2\.\d+$/);
  assert.equal(catalog['@effect/ui'], undefined);
  for (const component of selected) {
    const path = join(source, 'packages', component, 'package.json');
    const manifest = readJson(path);
    assert.equal(manifest.name, `@opsydyn/${component}`);
    manifest.version = version;
    if (zlozOnly && component === 'foldkit-zloz-force') {
      assert.equal(manifest.dependencies[viz], 'workspace:*');
      manifest.dependencies[viz] = vizVersion;
    }
    for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
      for (const name of Object.keys(manifest[field] ?? {})) {
        if (names.has(name)) manifest[field][name] = version;
      }
    }
    writeJson(path, manifest);
  }
  command('bun', ['install', '--ignore-scripts'], source);
  command('bun', ['install', '--frozen-lockfile', '--ignore-scripts'], source);
  const candidates = [];
  const seen = new Set();
  for (const component of selected) {
    command('bun', ['run', '--filter', `@opsydyn/${component}`, 'build'], source);
    const folder = join(source, 'packages', component);
    const packRoot = component === 'astro-effect-ui' ? join(folder, 'dist') : folder;
    if (component === 'astro-effect-ui') {
      const path = join(packRoot, 'package.json');
      const manifest = readJson(path);
      assert.equal(manifest.private, true);
      delete manifest.private;
      manifest.repository = {
        type: 'git',
        url: `${repository}.git`,
        directory: 'packages/astro-effect-ui',
      };
      // No tag here: `publish` chooses it once it knows what the registry holds.
      manifest.publishConfig = { access: 'public' };
      writeJson(path, manifest);
    }
    const [packed] = JSON.parse(
      quiet(
        'npm',
        ['pack', '--ignore-scripts', '--json', '--pack-destination', archives],
        packRoot,
      ),
    );
    const archive = join(archives, packed.filename);
    const manifest = JSON.parse(quiet('tar', ['-xOf', archive, 'package/package.json']));
    verifyCandidate(manifest, component, seen);
    candidates.push({ component, manifest, archive, integrity: packed.integrity });
  }
  await installConsumer(join(directory, 'packed-consumer'), candidates, catalog, true);
  writeJson(join(archives, 'candidates.json'), { sourceSha, catalog, candidates });
}

async function verifyRegistry(item, read, controlSha) {
  // Ten minutes. npm has taken more than four to show an attestation it had accepted.
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const metadata = await read();
    const url = metadata?.dist.attestations?.url;
    if (url) {
      const attestations = await registryRequest(url);
      const bytes = await registryRequest(metadata.dist.tarball, fetch, wait, true);
      if (attestations && bytes) {
        return verifyPublished(item, metadata, bytes, attestations, controlSha, [
          '.github/workflows/publish.yml',
        ]);
      }
    }
    await wait(5_000);
  }
  throw new Error(`Timed out verifying registry artifact and provenance for ${item.manifest.name}`);
}

/**
 * The renderer has no stable release yet, so the train owns its `latest` as well as its
 * `next`: npm installs a package by default, and shows its page, from `latest`. Once
 * `latest` names anything but a version of this train, a stable release owns it and the
 * train leaves it alone.
 */
const followsTrain = (latest) => latest === undefined || /^1\.0\.0-next\.\d+$/.test(latest);
const ownsLatest = (name, previous) => name === renderer && followsTrain(previous.latest);

/**
 * The tag a package is published under. npm keeps the README it shows on a package's page
 * from a publish under `latest` only: a version published under `next` and given `latest`
 * afterwards has both tags and an empty page. So where the train owns `latest` it publishes
 * there, and `next` is the tag it adds.
 */
const publishTag = (name, previous) => (ownsLatest(name, previous) ? 'latest' : 'next');

async function verifyTags(name, previous) {
  const owned = ownsLatest(name, previous);
  const asked = new Set();
  let seen = null;
  for (let attempt = 0; attempt < 48; attempt += 1) {
    const tags = await registryRequest(tagsUrl(name));
    if (!owned) {
      if (tags?.next === version) {
        assert.equal(tags.latest, previous.latest, `Unexpected latest tag change on ${name}`);
        return tags;
      }
    } else if (tags) {
      if (tags.next === version && tags.latest === version) return tags;
      seen = tags;
      // One tag came with the publish and the other is added. An earlier run may have
      // published under either, so each tag still short is asked for, once.
      for (const tag of ['latest', 'next']) {
        if (tags[tag] === version || asked.has(tag)) continue;
        asked.add(tag);
        const result = spawnSync('npm', ['dist-tag', 'add', `${name}@${version}`, tag], {
          stdio: 'inherit',
        });
        // The version is published and verified by now. A tag that will not move is
        // reported, not fatal: failing here would strand the packages still to publish.
        if (result.error || result.status !== 0) {
          console.warn(`npm kept ${tag} at ${tags[tag]} for ${name}; move it by hand`);
          return tags;
        }
      }
    }
    await wait(5_000);
  }
  if (seen) {
    console.warn(`npm has not shown both tags at ${version} for ${name}; check them by hand`);
    return seen;
  }
  throw new Error(`npm tags did not converge for ${name}`);
}

async function publish(sourceSha, directory) {
  const {
    catalog,
    candidates,
    sourceSha: stagedSha,
  } = readJson(join(directory, 'archives', 'candidates.json'));
  assert.equal(stagedSha, sourceSha);
  assert.equal(process.env.GITHUB_REPOSITORY, 'opsydyn/fold-kit-experiments');
  const controlSha = process.env.GITHUB_SHA;
  assert.match(controlSha, /^[a-f0-9]{40}$/);
  assert.deepEqual(
    candidates.map(({ component }) => component),
    selected,
  );
  const seen = new Set();
  const existing = new Map();
  for (const item of candidates) {
    verifyCandidate(item.manifest, item.component, seen);
    const { name } = item.manifest;
    item.archive = join(directory, 'archives', basename(item.archive));
    const digest = createHash('sha512').update(readFileSync(item.archive)).digest('base64');
    assert.equal(`sha512-${digest}`, item.integrity, `Staged archive changed for ${name}`);
    const lookup = () => registryRequest(releaseUrl(name));
    const metadata = await lookup();
    const tags = await registryRequest(tagsUrl(name));
    if (zlozOnly) {
      assert(['1.0.0-next.6', version].includes(tags?.next), 'Unexpected Zloz next tag');
      assert.equal(tags.latest, '0.13.0', 'Unexpected Zloz stable tag');
    }
    if (name === renderer || name === '@opsydyn/astro-foldkit') {
      assert(allowedAstroTags.includes(tags?.next), 'Unexpected Astro next tag');
      if (name === renderer && followsTrain(tags?.latest))
        assert(allowedAstroTags.includes(tags?.latest), 'Unexpected renderer latest');
    }
    const resumedRenderer =
      name === renderer &&
      sourceSha === firstPublication.product &&
      item.integrity === firstPublication.integrity &&
      metadata?.dist.integrity === firstPublication.integrity;
    if (resumedRenderer) assert([undefined, version].includes(tags?.latest));
    const rendererFirstPublish = resumedRenderer || (name === renderer && tags === null);
    const publishedSha = resumedRenderer ? firstPublication.controller : controlSha;
    if (metadata) await verifyRegistry(item, lookup, publishedSha);
    existing.set(name, {
      metadata,
      latest: rendererFirstPublish ? undefined : tags?.latest,
      publishedSha,
    });
  }
  const receipts = [];
  for (const item of candidates) {
    const { name } = item.manifest;
    const previous = existing.get(name);
    const lookup = () => registryRequest(releaseUrl(name));
    if (astroOnly && mode === 'publish-forwarder' && name === renderer) {
      assert(previous.metadata, 'Renderer must already be published and verified');
    }
    const tag = publishTag(name, previous);
    if (previous.metadata === null) {
      command('npm', [
        'publish',
        item.archive,
        '--ignore-scripts',
        '--access',
        'public',
        '--tag',
        tag,
        '--provenance',
      ]);
      await waitForPublication(item.component, lookup);
    }
    const receipt = await verifyRegistry(item, lookup, previous.publishedSha);
    const tags = await verifyTags(name, previous);
    if (astroOnly) {
      assert.equal(tags.next, version);
      if (ownsLatest(name, previous)) assert.equal(tags.latest, version);
    }
    receipts.push({ ...receipt, productSourceSha: sourceSha, tag, tags });
    writeJson(join(directory, 'archives', 'published.json'), receipts);
    console.log(`Registry verified ${name}@${version} under ${tag}`);
    if (astroOnly && mode === 'publish-renderer') return;
  }
  await installConsumer(join(directory, 'registry-consumer'), candidates, catalog, false);
}

const [mode, sourceSha, rawDirectory] = process.argv.slice(2);
assert.match(sourceSha ?? '', /^[a-f0-9]{40}$/);
assert(rawDirectory, 'Release staging directory is required');
assert(
  (astroOnly
    ? ['prepare', 'publish-renderer', 'publish-forwarder']
    : ['prepare', 'publish']
  ).includes(mode),
);
if ((astroOnly || zlozOnly) && mode !== 'prepare') assert.equal(sourceSha, process.env.GITHUB_SHA);
const directory = resolve(rawDirectory);
if (mode === 'prepare') await prepare(sourceSha, directory);
else await publish(sourceSha, directory);
