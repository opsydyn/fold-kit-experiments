/**
 * Phase A under local workerd: the identity Worker on Domain Durable Objects, driven by the
 * operator CLI and plain HTTP with virtual hostnames. Covers Q1 (local half), Q2, Q3, Q4,
 * the per-agent pass conditions, and local read latency.
 *
 *   bun run test:workerd
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { closeSync, mkdtempSync, openSync } from 'node:fs';
import { readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { verifySignature } from '@atproto/crypto';
import { IdResolver } from '@atproto/identity';
import { Schema } from 'effect';

import { stopLocalStack } from '../../../apps/zloz-team/tools/stop-local-stack';
import { call } from '../cli/send';
import { payloadFor, signPayload, signText } from '../cli/sign';
import { audienceFor, type Mutation } from '../src/admin-wire';
import { didKeyPrefix, signLowS } from '../src/multikey';
import { removeStageBundles } from './bundles';
import { localPds } from './pds-env';

const root = fileURLToPath(new URL('..', import.meta.url));
const scribe = 'did:web:scribe--core--zid.opsydyn.xyz';
const scribeHost = 'scribe--core--zid.opsydyn.xyz';

const unusedPort = () => {
  const reservation = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response() });
  const { port } = reservation;
  reservation.stop(true);
  return port ?? 0;
};

const port = unusedPort();
const connect = { host: '127.0.0.1', port };
const stage = `test-${crypto.randomUUID()}`;
const log = join(tmpdir(), `zid-workerd-${crypto.randomUUID()}.log`);
// The operator's key directory for this run: outside the repository, removed afterwards.
const zidHome = mkdtempSync(join(tmpdir(), 'zid-home-'));
/** The running local stack, owned by `beforeAll` and stopped by `afterAll`. */
type LocalStack = { child?: ReturnType<typeof Bun.spawn> };
const stack: LocalStack = {};

const Jwk = Schema.fromJsonString(
  Schema.Struct({
    kty: Schema.Literal('EC'),
    crv: Schema.Literal('P-256'),
    x: Schema.String,
    y: Schema.String,
    d: Schema.String,
  }),
);

const zid = (...args: Array<string>) => {
  const result = Bun.spawnSync([process.execPath, 'cli/zid.ts', ...args], {
    cwd: root,
    env: { ...process.env, ZID_HOME: zidHome },
  });
  return {
    code: result.exitCode,
    out: result.stdout.toString().trim(),
    err: result.stderr.toString().trim(),
  };
};

const keygen = zid('keygen');
const issuerDid = keygen.out;
// The stack also runs the operator's PDS, which needs credentials even when unused here.
const pds = await localPds(unusedPort());
const stackEnv = {
  ZID_PORT: String(port),
  ZID_STAGE: stage,
  ZID_ISSUER: issuerDid,
  ...pds.env,
};

const sending = ['--connect', `127.0.0.1:${port}`, '--stage', stage];

const readJwk = async (path: string) => Schema.decodeUnknownSync(Jwk)(await readFile(path, 'utf8'));

const signingKey = async (path: string) => {
  const { kty, crv, x, y, d } = await readJwk(path);
  return crypto.subtle.importKey(
    'jwk',
    { kty, crv, x, y, d },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
};

const issuerKey = () => signingKey(join(zidHome, 'issuer.jwk'));

const admin = (body: string) =>
  call({ connect, host: 'zid.opsydyn.xyz', path: '/admin', method: 'POST', body });

const signedBy = async (
  key: CryptoKey,
  command: Mutation,
  options: { audience?: string; expiring?: boolean } = {},
) =>
  signPayload(
    key,
    payloadFor({
      issuer: issuerDid,
      audience: options.audience ?? audienceFor(stage),
      command,
      now: Date.now(),
      // An expiring command lives 1.5 s, so the test can wait it out.
      ttlMillis: options.expiring === true ? 1500 : 60_000,
    }),
  );

const document = async (host: string) => {
  const reply = await call({ connect, host, path: '/.well-known/did.json' });
  return { status: reply.status, type: reply.headers.get('content-type'), body: reply.body };
};

type Method = {
  id: string;
  type: string;
  controller: string;
  publicKeyMultibase: string;
  rotatedOutAt?: number;
};
type Document = { id: string; alsoKnownAs: Array<string>; verificationMethod: Array<Method> };

const parsed = async (host: string): Promise<Document> => JSON.parse((await document(host)).body);

/** `fetch` for `@atproto/identity`: `https://<host>/…` goes to the local Worker under that host. */
const loopbackFetch = async (input: Request | URL | string) => {
  const url = new URL(input instanceof Request ? input.url : input);
  const reply = await call({ connect, host: url.hostname, path: url.pathname });
  return new Response(reply.status === 204 ? null : reply.body, {
    status: reply.status,
    headers: reply.headers,
  });
};

beforeAll(async () => {
  expect(keygen.code).toBe(0);
  expect(issuerDid).toMatch(/^did:key:zDn[1-9A-HJ-NP-Za-km-z]{46}$/);
  const fd = openSync(log, 'a', 0o600);
  stack.child = Bun.spawn(
    [process.execPath, 'tools/dev.ts', '--config', 'test-workerd/alchemy.run.ts'],
    {
      cwd: root,
      detached: true,
      stdin: 'ignore',
      stdout: fd,
      stderr: fd,
      env: { ...process.env, ...stackEnv },
    },
  );
  closeSync(fd);
  const started = performance.now();
  const deadline = Date.now() + 150_000;
  while (Date.now() < deadline) {
    const reply = await admin('{}').catch(() => undefined);
    if (reply !== undefined) {
      console.log(`stack answered after ${Math.round(performance.now() - started)} ms (local)`);
      return;
    }
    await Bun.sleep(500);
  }
  throw new Error(`the stack did not start: ${(await readFile(log, 'utf8')).slice(-4000)}`);
}, 160_000);

afterAll(async () => {
  if (stack.child !== undefined) await stopLocalStack(stack.child);
  await rm(zidHome, { recursive: true, force: true });
  await removeStageBundles(root, stage);
}, 30_000);

describe('the identity Worker under workerd', () => {
  test('routes by hostname', async () => {
    const unsigned = await admin('{}');
    expect([unsigned.status, unsigned.headers.get('x-zid')]).toEqual([401, '1']);
    const localhost = await call({
      connect,
      host: `127.0.0.1:${port}`,
      path: '/admin',
      method: 'POST',
      body: '{}',
    });
    expect(localhost.status).toBe(404);
    for (const host of [
      'opsydyn.xyz',
      'zloz.opsydyn.xyz',
      'techradar.opsydyn.xyz',
      scribeHost,
      'zid.opsydyn.xyz',
    ]) {
      expect([host, (await document(host)).status]).toEqual([host, 404]);
    }
    const put = await call({
      connect,
      host: scribeHost,
      path: '/.well-known/did.json',
      method: 'PUT',
      body: '',
    });
    expect([put.status, put.headers.get('allow')]).toEqual([405, 'GET, HEAD']);
  });

  test('the CLI registers an agent that meets the pass conditions', async () => {
    const key = zid('agent-key', 'scribe', 'core');
    expect(key.code).toBe(0);
    const registered = zid('register', 'scribe', 'core', '--key', key.out, ...sending);
    expect([registered.code, registered.err]).toEqual([0, '']);

    const handle = await call({ connect, host: scribeHost, path: '/.well-known/atproto-did' });
    expect([handle.status, handle.body]).toEqual([200, scribe]);
    const served = await document(scribeHost);
    expect([served.status, served.type]).toEqual([200, 'application/did+ld+json']);
    const doc: Document = JSON.parse(served.body);
    expect(doc.id).toBe(scribe);
    expect(doc.alsoKnownAs[0]).toBe(`at://${scribeHost}`);
    expect(doc.verificationMethod.find((method) => method.id === `${scribe}#atproto`)).toEqual({
      id: `${scribe}#atproto`,
      type: 'Multikey',
      controller: scribe,
      publicKeyMultibase: key.out,
    });
    const head = await call({
      connect,
      host: scribeHost,
      path: '/.well-known/did.json',
      method: 'HEAD',
    });
    expect([head.status, head.body]).toEqual([200, '']);
    // Rerunning register resumes: nothing is applied twice.
    const again = zid('register', 'scribe', 'core', '--key', key.out, ...sending);
    expect(again.code).toBe(0);
    expect((await parsed(scribeHost)).verificationMethod).toHaveLength(2);
    // An unregistered agent host serves nothing.
    expect((await document('other--core--zid.opsydyn.xyz')).status).toBe(404);
  });

  test('refuses what the issuer did not sign for this stage, now', async () => {
    const issuer = await issuerKey();
    const stranger = (
      await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
    ).privateKey;
    const register = { _tag: 'Register', did: 'did:web:refused--core--zid.opsydyn.xyz' } as const;
    const good = await signedBy(issuer, register);
    const { payload } = JSON.parse(good);
    const cases: Array<[string, string]> = [
      ['unsigned', JSON.stringify({ payload })],
      ['tampered', good.replace('refused--core', 'refusee--core')],
      ['a stranger’s key', await signedBy(stranger, register)],
      ['another stage', await signedBy(issuer, register, { audience: audienceFor('spike') })],
      [
        'another issuer named',
        await signText(issuer, payload.replace(issuerDid, 'did:key:zDnaeother')),
      ],
    ];
    for (const [name, body] of cases) {
      expect([name, (await admin(body)).status]).toEqual([name, 401]);
    }
    const expiring = await signedBy(issuer, register, { expiring: true });
    await Bun.sleep(2000);
    expect((await admin(expiring)).status).toBe(401);
    expect((await document('refused--core--zid.opsydyn.xyz')).status).toBe(404);
  }, 20_000);

  test('an identical replay returns the same receipt and applies nothing', async () => {
    const issuer = await issuerKey();
    const body = await signedBy(issuer, {
      _tag: 'Register',
      did: 'did:web:replay--core--zid.opsydyn.xyz',
    });
    const first = await admin(body);
    const second = await admin(body);
    expect(first.status).toBe(200);
    expect([second.status, second.body]).toEqual([200, first.body]);
    const fresh = await admin(
      await signedBy(issuer, { _tag: 'Register', did: 'did:web:replay--core--zid.opsydyn.xyz' }),
    );
    expect([fresh.status, fresh.body]).toEqual([409, '{"error":"AccountExists"}']);
  });

  test('Q3: a signature from before a rotation verifies by its numbered key', async () => {
    const [v1] = await readdir(join(zidHome, 'agents', 'scribe--core--zid'));
    const v1Key = await signingKey(join(zidHome, 'agents', 'scribe--core--zid', v1 ?? ''));
    const message = new TextEncoder().encode('signed by v1');
    const oldSignature = await signLowS(v1Key, message);

    const next = zid('agent-key', 'scribe', 'core');
    const rotated = zid('rotate', 'scribe', 'core', '--key', next.out, ...sending);
    expect([rotated.code, rotated.err]).toEqual([0, '']);
    const doc = await parsed(scribeHost);
    const by = (fragment: string) =>
      doc.verificationMethod.find((method) => method.id === `${scribe}#${fragment}`)
        ?.publicKeyMultibase ?? '';
    expect(by('atproto')).toBe(next.out);
    expect(await verifySignature(`${didKeyPrefix}${by('atproto-1')}`, message, oldSignature)).toBe(
      true,
    );
    expect(await verifySignature(`${didKeyPrefix}${by('atproto')}`, message, oldSignature)).toBe(
      false,
    );
    const nextKey = await signingKey(
      join(zidHome, 'agents', 'scribe--core--zid', `${next.out}.jwk`),
    );
    const newSignature = await signLowS(nextKey, message);
    expect(await verifySignature(`${didKeyPrefix}${by('atproto')}`, message, newSignature)).toBe(
      true,
    );
    expect(await verifySignature(`${didKeyPrefix}${by('atproto-2')}`, message, newSignature)).toBe(
      true,
    );
  });

  test('Q1 (local): @atproto/identity resolves the handle, the DID and its key', async () => {
    const resolver = new IdResolver({ fetch: loopbackFetch, timeout: 5000 });
    // HTTP only: no DNS lookup leaves the machine.
    expect(await resolver.handle.resolveHttp(scribeHost)).toBe(scribe);
    expect(await resolver.handle.resolveHttp('other--core--zid.opsydyn.xyz')).toBeUndefined();
    const doc = await resolver.did.resolve(scribe, true);
    expect(doc?.id).toBe(scribe);
    const current = (await parsed(scribeHost)).verificationMethod[0]?.publicKeyMultibase;
    expect(await resolver.did.resolveAtprotoKey(scribe, true)).toBe(`${didKeyPrefix}${current}`);
    // Without a PDS, the full atproto data is refused: phase A claims no PDS.
    await expect(resolver.did.resolveAtprotoData(scribe, true)).rejects.toThrow(/pds/);
  });

  test('local read latency of a DID document', async () => {
    const coldStart = performance.now();
    await document('replay--core--zid.opsydyn.xyz');
    const cold = performance.now() - coldStart;
    const warm: Array<number> = [];
    for (let round = 0; round < 20; round += 1) {
      const start = performance.now();
      expect((await document(scribeHost)).status).toBe(200);
      warm.push(performance.now() - start);
    }
    warm.sort((a, b) => a - b);
    console.log(
      `did.json local latency: first read of a key ${cold.toFixed(1)} ms; warm median ${(warm[10] ?? 0).toFixed(1)} ms (20 reads)`,
    );
  });

  test('retire: the document stays with every key rotated out; the handle and name are gone', async () => {
    const retired = zid('retire', 'scribe', 'core', ...sending);
    expect([retired.code, retired.err]).toEqual([0, '']);
    const doc = await parsed(scribeHost);
    expect(doc.alsoKnownAs).toEqual([]);
    expect(
      doc.verificationMethod.map((method) => [method.id, (method.rotatedOutAt ?? 0) > 0]),
    ).toEqual([
      [`${scribe}#atproto-1`, true],
      [`${scribe}#atproto-2`, true],
    ]);
    expect(
      (await call({ connect, host: scribeHost, path: '/.well-known/atproto-did' })).status,
    ).toBe(404);
    const key = zid('agent-key', 'scribe', 'core');
    const reissue = zid('register', 'scribe', 'core', '--key', key.out, ...sending);
    expect(reissue.code).toBe(1);
    expect(reissue.out).toContain('409 {"error":"Retired"}');
  });

  test('Q2: no private key reaches the Worker, its environment or Alchemy state', async () => {
    const secrets: Array<string> = [(await readJwk(join(zidHome, 'issuer.jwk'))).d];
    for (const file of await readdir(join(zidHome, 'agents', 'scribe--core--zid'))) {
      secrets.push((await readJwk(join(zidHome, 'agents', 'scribe--core--zid', file))).d);
    }
    expect(secrets.length).toBeGreaterThanOrEqual(3);
    const environment = JSON.stringify(stackEnv);
    const files: Array<string> = [];
    const walk = async (directory: string): Promise<void> => {
      for (const entry of await readdir(directory)) {
        const path = join(directory, entry);
        if ((await stat(path)).isDirectory()) await walk(path);
        else files.push(path);
      }
    };
    await walk(join(root, '.alchemy'));
    expect(files.length).toBeGreaterThan(0);
    const scanned = [environment, await readFile(log, 'utf8')];
    for (const file of files) scanned.push((await readFile(file)).toString('latin1'));
    for (const text of scanned) {
      for (const secret of secrets) expect(text.includes(secret)).toBe(false);
      expect(/"d"\s*:/.test(text)).toBe(false);
    }
    // Every key file is the operator's alone.
    expect(((await stat(join(zidHome, 'issuer.jwk'))).mode & 0o777).toString(8)).toBe('600');
    console.log(
      `Q2 scanned ${files.length} Alchemy state files, the stack log and its environment`,
    );
  });
});
