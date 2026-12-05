/** The operator CLI's refusals: keys stay out of Git checkouts, and sends stay local. */
import { afterAll, describe, expect, test } from 'bun:test';
import { existsSync, mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const outside = mkdtempSync(join(tmpdir(), 'zid-cli-'));

const zid = (home: string, ...args: Array<string>) => {
  const result = Bun.spawnSync([process.execPath, 'cli/zid.ts', ...args], {
    cwd: root,
    env: { ...process.env, ZID_HOME: home },
  });
  return { code: result.exitCode, out: result.stdout.toString(), err: result.stderr.toString() };
};

afterAll(() => rm(outside, { recursive: true, force: true }));

describe('zid', () => {
  test('refuses to write a key inside the repository', () => {
    const inside = join(root, '.zid-test-keys');
    const result = zid(inside, 'keygen');
    expect(result.code).toBe(1);
    expect(result.err).toContain('inside the repository');
    expect(existsSync(inside)).toBe(false);
  });

  test('writes the issuer key once, mode 0600, and prints only its did:key', () => {
    const first = zid(outside, 'keygen');
    expect(first.code).toBe(0);
    expect(first.out.trim()).toMatch(/^did:key:zDn[1-9A-HJ-NP-Za-km-z]{46}$/);
    expect(first.out).not.toContain('"d"');
    const mode = Bun.spawnSync([
      'stat',
      '-f',
      '%Lp',
      join(outside, 'issuer.jwk'),
    ]).stdout.toString();
    expect(mode.trim()).toBe('600');
    const again = zid(outside, 'keygen');
    expect([again.code, again.err.includes('already exists')]).toEqual([1, true]);
  });

  test('--remote targets only the spike stage, and only declared hosts', () => {
    const otherStage = zid(outside, 'retire', 'scribe', 'core', '--stage', 'prod', '--remote');
    expect([otherStage.code, otherStage.err.includes('only the spike stage')]).toEqual([1, true]);
    const undeclared = zid(
      outside,
      'register',
      'scribe',
      'core',
      '--key',
      `zDn${'a'.repeat(46)}`,
      '--stage',
      'spike',
      '--remote',
    );
    expect([undeclared.code, undeclared.err.includes('not in src/hosts.ts')]).toEqual([1, true]);
  });

  test('sends only to a local Worker, for a named stage', () => {
    const noConnect = zid(outside, 'retire', 'scribe', 'core', '--stage', 'spike');
    expect([noConnect.code, noConnect.err.includes('or --remote')]).toEqual([1, true]);
    const remote = zid(
      outside,
      'retire',
      'scribe',
      'core',
      '--stage',
      'spike',
      '--connect',
      'zid.opsydyn.xyz:443',
    );
    expect([remote.code, remote.err.includes('local Worker only')]).toEqual([1, true]);
    const badName = zid(
      outside,
      'retire',
      'ab',
      'core',
      '--stage',
      'spike',
      '--connect',
      '127.0.0.1:1',
    );
    expect(badName.code).toBe(1);
  });
});
