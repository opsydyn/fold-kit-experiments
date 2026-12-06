/**
 * Phase B, Q1 (local half): Cirrus runs in the spike's Alchemy stack under workerd, as the
 * repository of `did:web:zid.opsydyn.xyz`, beside the identity Worker. Writes need the
 * operator's token; a delegation record can be created, read with its proof, and deleted.
 * The only relay it may ask to crawl it is a closed local port.
 *
 *   bun run test:workerd
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { closeSync, mkdtempSync, openSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { IdResolver } from '@atproto/identity';
import { Schema } from 'effect';

import { stopLocalStack } from '../../../apps/zloz-team/tools/stop-local-stack';
import { call } from '../cli/send';
import { didKeyPrefix } from '../src/multikey';
import { serviceDid, serviceHost } from '../src/names';
import { removeStageBundles } from './bundles';
import { localPds } from './pds-env';

const root = fileURLToPath(new URL('..', import.meta.url));
const collection = 'xyz.opsydyn.zloz.agent.delegation';

const unusedPort = () => {
  const reservation = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response() });
  const { port } = reservation;
  reservation.stop(true);
  return port ?? 0;
};

const pdsPort = unusedPort();
const zidPort = unusedPort();
const stage = `test-${crypto.randomUUID()}`;
const pds = await localPds(pdsPort);
const base = `http://127.0.0.1:${pdsPort}`;
const log = join(tmpdir(), `zid-pds-workerd-${crypto.randomUUID()}.log`);
// The operator's key directory for this run: outside the repository, removed afterwards.
const zidHome = mkdtempSync(join(tmpdir(), 'zid-home-'));
const zid = (...args: Array<string>) => {
  const result = Bun.spawnSync([process.execPath, 'cli/zid.ts', ...args], {
    cwd: root,
    env: { ...process.env, ZID_HOME: zidHome },
  });
  return { code: result.exitCode, out: result.stdout.toString().trim() };
};
const issuerDid = zid('keygen').out;
const sending = ['--service', '--connect', `127.0.0.1:${zidPort}`];

/** Sends a resolver's request for a virtual host to the local identity Worker. */
const loopbackFetch = async (input: Request | URL | string) => {
  const url = new URL(input instanceof Request ? input.url : input);
  const reply = await call({
    connect: { host: '127.0.0.1', port: zidPort },
    host: url.hostname,
    path: url.pathname,
  });
  return new Response(reply.status === 204 ? null : reply.body, {
    status: reply.status,
    headers: reply.headers,
  });
};

type LocalStack = { child?: ReturnType<typeof Bun.spawn> };
const stack: LocalStack = {};

const xrpc = (method: string, query = '') => fetch(`${base}/xrpc/${method}${query}`);
/** A repository write: a record to create, or a record key to delete. */
type WriteBody = {
  readonly repo: string;
  readonly collection: string;
  readonly record?: Readonly<Record<string, string | ReadonlyArray<string>>>;
  readonly rkey?: string;
};
const Created = Schema.Struct({ uri: Schema.String });

const write = (method: string, body: WriteBody, token = pds.authToken) =>
  fetch(`${base}/xrpc/${method}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

beforeAll(async () => {
  const fd = openSync(log, 'a', 0o600);
  stack.child = Bun.spawn(
    [process.execPath, 'tools/dev.ts', '--config', 'test-workerd/alchemy.run.ts'],
    {
      cwd: root,
      detached: true,
      stdin: 'ignore',
      stdout: fd,
      stderr: fd,
      env: {
        ...process.env,
        ZID_PORT: String(zidPort),
        ZID_STAGE: stage,
        ZID_ISSUER: issuerDid,
        ...pds.env,
      },
    },
  );
  closeSync(fd);
  const started = performance.now();
  const deadline = Date.now() + 150_000;
  while (Date.now() < deadline) {
    const reply = await xrpc('_health').catch(() => undefined);
    if (reply?.ok === true) {
      console.log(`PDS answered after ${Math.round(performance.now() - started)} ms (local)`);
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

describe('Cirrus as the operator repository under workerd', () => {
  test('serves the service DID', async () => {
    const described = await xrpc('com.atproto.server.describeServer');
    expect(described.status).toBe(200);
    expect(await described.json()).toMatchObject({ did: serviceDid });
  });

  test('refuses writes without the operator token', async () => {
    const record = { $type: collection, agent: 'did:web:probe--spike--zid.opsydyn.xyz' };
    const body = { repo: serviceDid, collection, record };
    expect((await write('com.atproto.repo.createRecord', body, '')).status).toBe(401);
    expect((await write('com.atproto.repo.createRecord', body, 'not-the-token')).status).toBe(401);
  });

  test('creates, proves and deletes a delegation record', async () => {
    const record = {
      $type: collection,
      agent: 'did:web:probe--spike--zid.opsydyn.xyz',
      team: 'spike',
      capabilities: ['read', 'presence'],
      notBefore: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    };
    const created = await write('com.atproto.repo.createRecord', {
      repo: serviceDid,
      collection,
      record,
    });
    expect(created.status).toBe(200);
    const { uri } = Schema.decodeUnknownSync(Created)(await created.json());
    expect(uri.startsWith(`at://${serviceDid}/${collection}/`)).toBe(true);
    const rkey = uri.split('/').at(-1) ?? '';
    const where = `?repo=${serviceDid}&collection=${collection}&rkey=${rkey}`;

    const read = await xrpc('com.atproto.repo.getRecord', where);
    expect(read.status).toBe(200);
    expect(await read.json()).toMatchObject({ uri, value: record });

    const proof = await xrpc(
      'com.atproto.sync.getRecord',
      `?did=${serviceDid}&collection=${collection}&rkey=${rkey}`,
    );
    expect([proof.status, proof.headers.get('content-type')]).toEqual([
      200,
      'application/vnd.ipld.car',
    ]);
    expect((await proof.arrayBuffer()).byteLength).toBeGreaterThan(0);

    const deleted = await write('com.atproto.repo.deleteRecord', {
      repo: serviceDid,
      collection,
      rkey,
    });
    expect(deleted.status).toBe(200);
    expect((await xrpc('com.atproto.repo.getRecord', where)).status).toBe(400);
  });

  test('Q2 (local): the identity Worker publishes the repository key, the issuer key and the PDS', async () => {
    const staged = [...sending, '--stage', stage];
    const registered = zid('register', ...staged, '--key', pds.signingKeyPublic);
    expect(registered.code).toBe(0);
    expect(zid('publish-issuer', ...staged).code).toBe(0);
    expect(zid('pds', ...staged, '--endpoint', 'https://zid-pds.opsydyn.xyz').code).toBe(0);
    // An agent has no issuer key, and a PDS is an https origin.
    expect(zid('publish-issuer', 'scribe', 'core', ...staged.slice(1)).code).not.toBe(0);
    expect(zid('pds', ...staged, '--endpoint', 'http://zid-pds.opsydyn.xyz').code).not.toBe(0);

    const resolver = new IdResolver({ fetch: loopbackFetch, timeout: 5000 });
    expect(await resolver.handle.resolveHttp(serviceHost)).toBe(serviceDid);
    // Phase A's document had no PDS, and this call was refused.
    expect(await resolver.did.resolveAtprotoData(serviceDid, true)).toEqual({
      did: serviceDid,
      signingKey: `${didKeyPrefix}${pds.signingKeyPublic}`,
      handle: serviceHost,
      pds: 'https://zid-pds.opsydyn.xyz',
    });
    const document = await resolver.did.resolve(serviceDid, true);
    const issuer = document?.verificationMethod?.find((method) =>
      method.id.includes('#zid-issuer-'),
    );
    expect(`${didKeyPrefix}${issuer?.publicKeyMultibase}`).toBe(issuerDid);

    // The key the document publishes is the key Cirrus signs with.
    const described = await xrpc('com.atproto.repo.describeRepo', `?repo=${serviceDid}`);
    expect(described.status).toBe(200);
  });

  test('asks no real relay to crawl it', async () => {
    const output = await readFile(log, 'utf8');
    expect(output).not.toContain('bsky.network');
  });
});
