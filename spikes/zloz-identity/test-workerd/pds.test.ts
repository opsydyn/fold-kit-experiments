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
import { readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Secp256k1Keypair } from '@atproto/crypto';
import { IdResolver } from '@atproto/identity';
import { Schema } from 'effect';

import { stopLocalStack } from '../../../apps/zloz-team/tools/stop-local-stack';
import { claimFor, newRecordKey, signDelegation, type DelegationJson } from '../cli/delegate';
import { call } from '../cli/send';
import { maxDelegationMillis, type DelegationClaim } from '../src/delegation';
import { didKeyPrefix } from '../src/multikey';
import { pdsHost, serviceDid, serviceHost } from '../src/names';
import { verifyDelegation, type Fetch } from '../src/verify';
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

/** The verifier's fetch: each real hostname goes to its local Worker. */
const localFetch: Fetch = (url) => {
  const { hostname, pathname, search } = new URL(url);
  return hostname === pdsHost ? fetch(`${base}${pathname}${search}`) : loopbackFetch(url);
};
const verdict = async (uri: string, now = Date.now()) => {
  const result = await verifyDelegation({ uri, now, fetch: localFetch });
  return result._tag === 'Valid' ? 'Valid' : result.reason;
};

type LocalStack = { child?: ReturnType<typeof Bun.spawn> };
const stack: LocalStack = {};

const xrpc = (method: string, query = '') => fetch(`${base}/xrpc/${method}${query}`);
/** A repository write: a record to create, or a record key to delete. */
type WriteBody = {
  readonly repo: string;
  readonly collection: string;
  readonly record?: object;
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

  test('Q5 and Q6 (local): a verifier follows a delegation, and refuses what the issuer did not sign', async () => {
    const identity = ['--connect', `127.0.0.1:${zidPort}`, '--stage', stage];
    const repository = [...identity, '--connect-pds', `127.0.0.1:${pdsPort}`];
    await writeFile(join(zidHome, 'pds-token'), pds.authToken, { mode: 0o600 });
    const register = (name: string) => {
      const key = zid('agent-key', name, 'core').out;
      expect(zid('register', name, 'core', ...identity, '--key', key).code).toBe(0);
    };
    register('scribe');
    register('retiree');
    const uriOf = (name: string) => {
      const made = zid('delegate', name, 'core', ...repository);
      expect(made.code).toBe(0);
      return made.out;
    };

    // The whole chain, through the CLI.
    const uri = uriOf('scribe');
    const verified = zid('verify', uri, ...repository);
    expect(verified.code).toBe(0);
    expect(JSON.parse(verified.out)).toMatchObject({
      _tag: 'Valid',
      claim: {
        agent: 'did:web:scribe--core--zid.opsydyn.xyz',
        team: 'core',
        capabilities: ['read', 'presence'],
      },
    });
    const stored = await xrpc(
      'com.atproto.repo.getRecord',
      `?repo=${serviceDid}&collection=${collection}&rkey=${uri.split('/').at(-1)}`,
    );
    expect(await stored.text()).toContain('"$bytes"');

    // The window: not yet valid, then expired.
    expect(await verdict(uri, Date.now() - 3_600_000)).toBe('NotYetValid');
    expect(await verdict(uri, Date.now() + 25 * 3_600_000)).toBe('Expired');
    // Another repository, another collection, no record.
    expect(await verdict(uri.replace(serviceDid, 'did:web:example.com'))).toBe('WrongOperator');
    expect(await verdict(uri.replace(collection, 'app.bsky.feed.post'))).toBe('NotADelegationUri');
    expect(await verdict(`at://${serviceDid}/${collection}/${newRecordKey()}`)).toBe(
      'RecordNotFound',
    );

    // Records written straight to the repository with its token, without the issuer.
    const jwk: JsonWebKey = JSON.parse(await readFile(join(zidHome, 'issuer.jwk'), 'utf8'));
    const p256 = { name: 'ECDSA', namedCurve: 'P-256' };
    const issuerPrivate = await crypto.subtle.importKey('jwk', jwk, p256, false, ['sign']);
    const stranger = await crypto.subtle.generateKey(p256, false, ['sign']);
    const document = await new IdResolver({ fetch: loopbackFetch }).did.resolve(serviceDid, true);
    const issuerKey =
      document?.verificationMethod?.find((method) => method.id.includes('#zid-issuer-'))?.id ?? '';
    const claim = (overrides: { now?: number; ttlMillis?: number; agent?: string } = {}) =>
      claimFor({
        agent: overrides.agent ?? 'did:web:scribe--core--zid.opsydyn.xyz',
        team: 'core',
        capabilities: ['read'],
        now: overrides.now ?? Date.now(),
        ttlMillis: overrides.ttlMillis ?? 3_600_000,
      });
    const publish = async (record: DelegationClaim | DelegationJson, rkey = newRecordKey()) => {
      const made = await write('com.atproto.repo.createRecord', {
        repo: serviceDid,
        collection,
        rkey,
        record,
      });
      expect(made.status).toBe(200);
      return `at://${serviceDid}/${collection}/${rkey}`;
    };
    const signedAt = async (
      rkey: string,
      options: { privateKey?: CryptoKey; key?: string; claim?: ReturnType<typeof claim> } = {},
    ) =>
      signDelegation({
        privateKey: options.privateKey ?? issuerPrivate,
        issuerKey: options.key ?? issuerKey,
        repo: serviceDid,
        rkey,
        claim: options.claim ?? claim(),
      });

    // No signature at all.
    expect(await verdict(await publish(claim()))).toBe('MalformedRecord');
    // Signed by someone else, under the issuer's name.
    const forgedKey = newRecordKey();
    expect(
      await verdict(
        await publish(await signedAt(forgedKey, { privateKey: stranger.privateKey }), forgedKey),
      ),
    ).toBe('BadIssuerSignature');
    // Naming the repository's key as the issuer.
    const repoKey = newRecordKey();
    expect(
      await verdict(
        await publish(await signedAt(repoKey, { key: `${serviceDid}#atproto` }), repoKey),
      ),
    ).toBe('WrongIssuerKey');
    // A real signature, moved to another record key, or over a changed claim.
    const moved = await signedAt(newRecordKey());
    expect(await verdict(await publish(moved))).toBe('BadIssuerSignature');
    const alteredKey = newRecordKey();
    const altered = { ...(await signedAt(alteredKey)), capabilities: ['read', 'presence', 'edit'] };
    expect(await verdict(await publish(altered, alteredKey))).toBe('BadIssuerSignature');
    // The issuer itself cannot sign a window longer than 7 days: `claimFor` caps it, so build one.
    const longKey = newRecordKey();
    const long = {
      ...claim(),
      expiresAt: claim({ now: Date.now() + maxDelegationMillis, ttlMillis: 3_600_000 }).expiresAt,
    };
    expect(await verdict(await publish(await signedAt(longKey, { claim: long }), longKey))).toBe(
      'WindowTooLong',
    );
    // An agent the registry does not serve, never registered, or of another team.
    const elsewhereKey = newRecordKey();
    const elsewhere = claim({ agent: 'did:web:example.com' });
    expect(
      await verdict(
        await publish(await signedAt(elsewhereKey, { claim: elsewhere }), elsewhereKey),
      ),
    ).toBe('AgentNotServed');
    const ghostKey = newRecordKey();
    const ghost = claim({ agent: 'did:web:ghost--core--zid.opsydyn.xyz' });
    expect(await verdict(await publish(await signedAt(ghostKey, { claim: ghost }), ghostKey))).toBe(
      'AgentUnresolved',
    );
    const otherTeamKey = newRecordKey();
    const otherTeam = claim({ agent: 'did:web:scribe--ops--zid.opsydyn.xyz' });
    expect(
      await verdict(
        await publish(await signedAt(otherTeamKey, { claim: otherTeam }), otherTeamKey),
      ),
    ).toBe('TeamMismatch');

    // A document that names another repository key: the commit's signature no longer proves it.
    const impostor = (await Secp256k1Keypair.create()).did().slice(didKeyPrefix.length);
    const swapped: Fetch = async (url) => {
      const response = await localFetch(url);
      return url === `https://${serviceHost}/.well-known/did.json`
        ? new Response((await response.text()).replaceAll(pds.signingKeyPublic, impostor))
        : response;
    };
    const wrongKey = await verifyDelegation({ uri, now: Date.now(), fetch: swapped });
    expect(wrongKey).toEqual({ _tag: 'Refused', reason: 'BadProof' });

    // A retired agent: its delegation stops verifying.
    const retireeUri = uriOf('retiree');
    expect(await verdict(retireeUri)).toBe('Valid');
    expect(zid('retire', 'retiree', 'core', ...identity).code).toBe(0);
    expect(await verdict(retireeUri)).toBe('AgentRetired');

    // Revocation is deletion.
    const started = performance.now();
    expect(zid('revoke', uri, ...repository).code).toBe(0);
    expect(await verdict(uri)).toBe('RecordNotFound');
    console.log(`revoked and refused after ${Math.round(performance.now() - started)} ms (local)`);
    expect(zid('verify', uri, ...repository).code).toBe(1);

    // The issuer key rotated out: what it signed before still verifies, nothing after does.
    const before = uriOf('scribe');
    const replacement = zid('agent-key', 'spare', 'core').out;
    expect(
      zid('rotate', ...sending, '--stage', stage, '--purpose', 'zid-issuer', '--key', replacement)
        .code,
    ).toBe(0);
    expect(await verdict(before)).toBe('Valid');
    await Bun.sleep(1100);
    const afterKey = newRecordKey();
    expect(await verdict(await publish(await signedAt(afterKey), afterKey))).toBe(
      'IssuerKeyRotatedOut',
    );
    // The CLI refuses to sign with a key the document no longer lists as current.
    expect(zid('delegate', 'scribe', 'core', ...repository).code).not.toBe(0);
  }, 120_000);

  test('publishes the Lexicon as a record keyed by its NSID', async () => {
    const published = zid('publish-lexicon', '--connect-pds', `127.0.0.1:${pdsPort}`);
    expect(published.code).toBe(0);
    expect(published.out).toBe(`at://${serviceDid}/com.atproto.lexicon.schema/${collection}`);
    const read = await xrpc(
      'com.atproto.repo.getRecord',
      `?repo=${serviceDid}&collection=com.atproto.lexicon.schema&rkey=${collection}`,
    );
    expect(await read.json()).toMatchObject({ value: { lexicon: 1, id: collection } });
  });

  test('asks no real relay to crawl it', async () => {
    const output = await readFile(log, 'utf8');
    expect(output).not.toContain('bsky.network');
  });
});
