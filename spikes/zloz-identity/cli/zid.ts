/**
 * `zid`: the operator CLI. It holds the issuer's private key on this machine, signs each
 * command, and sends it to the identity Worker. The Worker only ever sees the public key.
 *
 *   zid keygen                          writes the issuer key, prints its did:key pin
 *   zid agent-key <agent> <team>        writes a new agent key, prints its multibase
 *   zid register <agent> <team> --key <multibase>
 *   zid rotate <agent> <team> --key <multibase>
 *   zid retire <agent> <team>
 *   zid publish-issuer --service        publishes the issuer's public key as `#zid-issuer-<n>`
 *   zid pds --service --endpoint <url>  names the account's PDS in its DID document
 *   zid delegate <agent> <team> [--capabilities read,presence] [--hours 24]
 *   zid revoke <at-uri>                 deletes a delegation record
 *   zid verify <at-uri>                 follows a delegation from its record to its agent
 *   zid publish-lexicon                 publishes the delegation Lexicon in the repository
 *   zid pds-secrets                     writes the PDS's credentials, prints its public key
 *
 * The four repository commands also take `--connect-pds 127.0.0.1:<port>` locally. Writes
 * use the PDS's operator token, read from `$ZID_HOME/pds-token`.
 *
 * `--service` targets the service account, `did:web:zid.opsydyn.xyz`, in place of
 * `<agent> <team>`. Its `--key` is the repository's signing key, which the PDS holds.
 *
 * Every command that sends takes `--stage <stage>`, and either `--connect 127.0.0.1:<port>`
 * for a local Worker or `--remote` for the deployed spike stage. A remote `register` first
 * checks that the agent's host is a declared alias (`src/hosts.ts`), served by this Worker
 * and unregistered: Alchemy attaches the hostname, so the hostname preflight runs before
 * the alias is declared and deployed, not here.
 *
 * Keys live in `$ZID_HOME` (default `~/.config/zid`), mode 0600, never inside a Git
 * checkout. A command answered with 503 is resent as the same signed body until it expires,
 * so it can apply at most once.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { Secp256k1Keypair } from '@atproto/crypto';
import { Option, Result, Schema } from 'effect';

import { audienceFor, type Mutation } from '../src/admin-wire';
import { delegationCollection } from '../src/delegation';
import { agentHosts } from '../src/hosts';
import {
  didKeyPrefix,
  encodeP256Multikey,
  multikeyPattern,
  secp256k1MultikeyPattern,
} from '../src/multikey';
import {
  agentDid,
  hostOf,
  pdsEndpoint,
  pdsHost,
  serviceAccount,
  serviceDid,
  serviceHost,
  type AccountDid,
} from '../src/names';
import { verifyDelegation, type Fetch } from '../src/verify';
import { claimFor, newRecordKey, signDelegation } from './delegate';
import { call, remote, type Reply } from './send';
import { issuerDidKey, payloadFor, signPayload } from './sign';

const ttlMillis = 60_000;

const PrivateJwk = Schema.fromJsonString(
  Schema.Struct({
    kty: Schema.Literal('EC'),
    crv: Schema.Literal('P-256'),
    x: Schema.String,
    y: Schema.String,
    d: Schema.String,
  }),
);

const stop = (message: string): never => {
  console.error(`zid: ${message}`);
  process.exit(1);
};

const home = () => resolve(process.env.ZID_HOME ?? join(homedir(), '.config', 'zid'));

const checkout = (directory: string): string | undefined => {
  const top = Result.try(() =>
    execFileSync('git', ['-C', directory, 'rev-parse', '--show-toplevel'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim(),
  );
  return Result.isSuccess(top) && top.success !== '' ? top.success : undefined;
};

const inside = (path: string, root: string) => {
  const between = relative(root, path);
  return between === '' || (!between.startsWith('..') && !between.startsWith('/'));
};

/** Refuses a key path inside this repository or any Git checkout. */
const refuseCheckout = async (path: string) => {
  const repository = checkout(dirname(fileURLToPath(import.meta.url)));
  if (repository !== undefined && inside(path, repository)) {
    stop(`refusing to write a key inside the repository: ${path}`);
  }
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const enclosing = checkout(dirname(path));
  if (enclosing !== undefined) stop(`refusing to write a key inside a Git checkout: ${path}`);
};

/** Writes a new secret file, mode 0600, outside any checkout; never overwrites one. */
const writeSecret = async (path: string, text: string) => {
  await refuseCheckout(path);
  const exists = await readFile(path).then(
    () => true,
    () => false,
  );
  if (exists) stop(`a key already exists at ${path}`);
  await writeFile(path, text, { mode: 0o600, flag: 'wx' });
  await chmod(path, 0o600);
};

const writeKey = async (path: string, key: CryptoKey) =>
  writeSecret(path, JSON.stringify(await crypto.subtle.exportKey('jwk', key)));

const generate = () =>
  crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);

const multibaseOf = async (publicKey: CryptoKey) => {
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey));
  const encoded = encodeP256Multikey(raw);
  return Result.isSuccess(encoded) ? encoded.success : stop(encoded.failure.reason);
};

/** The issuer's signing key and its did:key, from the JWK on this machine. */
const loadIssuer = async () => {
  const path = join(home(), 'issuer.jwk');
  const text = await readFile(path, 'utf8').catch(() => stop(`no issuer key at ${path}`));
  const jwk = Schema.decodeUnknownOption(PrivateJwk)(text);
  if (Option.isNone(jwk)) return stop(`${path} is not a P-256 private JWK`);
  const { kty, crv, x, y, d } = jwk.value;
  const algorithm = { name: 'ECDSA', namedCurve: 'P-256' };
  const privateKey = await crypto.subtle.importKey('jwk', { kty, crv, x, y, d }, algorithm, false, [
    'sign',
  ]);
  const publicKey = await crypto.subtle.importKey(
    'jwk',
    { kty, crv, x, y, ext: true },
    algorithm,
    true,
    ['verify'],
  );
  return { privateKey, didKey: await issuerDidKey(publicKey) };
};

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    connect: { type: 'string' },
    remote: { type: 'boolean' },
    stage: { type: 'string' },
    key: { type: 'string' },
    purpose: { type: 'string' },
    service: { type: 'boolean' },
    endpoint: { type: 'string' },
    'connect-pds': { type: 'string' },
    capabilities: { type: 'string' },
    hours: { type: 'string' },
  },
});

const stage = () => values.stage ?? stop('pass --stage: the audience names the stage');

type Request = {
  readonly host: string;
  readonly path: string;
  readonly method?: string;
  readonly body?: string;
};

/** Where requests go: the deployed spike stage, or a local Worker under a virtual host. */
const transport = (): ((request: Request) => Promise<Reply>) => {
  if (values.remote === true) {
    if (values.connect !== undefined) stop('pass --remote or --connect, not both');
    if (stage() !== 'spike') stop('only the spike stage is deployed');
    return remote;
  }
  const target =
    values.connect ?? stop('pass --connect 127.0.0.1:<port>, or --remote for the spike stage');
  const [host, port] = target.split(':');
  if (host !== '127.0.0.1' && host !== 'localhost') stop('--connect takes a local Worker only');
  const connect = { host: host ?? '127.0.0.1', port: Number(port) };
  return (request) => call({ connect, ...request });
};

const agent = (): AccountDid => {
  const [, name, team] = positionals;
  if (values.service === true) {
    return name === undefined ? serviceAccount : stop('pass --service or <agent> <team>, not both');
  }
  const did = agentDid(name ?? '', team ?? '');
  return Result.isSuccess(did) ? did.success : stop(did.failure.reason);
};

const multibase = () => {
  const key = values.key ?? stop('pass --key <multibase>');
  if (!multikeyPattern.test(key) && !secp256k1MultikeyPattern.test(key)) {
    stop('--key is not a P-256 or secp256k1 multikey');
  }
  return key;
};

const sleep = (millis: number) => new Promise((done) => setTimeout(done, millis));

/** Signs once, then sends that same body until it is answered or expires. */
const send = async (command: Mutation): Promise<Reply> => {
  const to = transport();
  const issuer = await loadIssuer();
  const payload = payloadFor({
    issuer: issuer.didKey,
    audience: audienceFor(stage()),
    command,
    now: Date.now(),
    ttlMillis,
  });
  const body = await signPayload(issuer.privateKey, payload);
  while (true) {
    const reply = await to({
      host: serviceHost,
      path: '/admin',
      method: 'POST',
      body,
    }).catch(() => undefined);
    if (reply !== undefined && reply.status !== 503) return reply;
    if (Date.now() + 1000 >= payload.expiresAt) {
      return stop(
        `${command._tag} unanswered before it expired: read the state before signing again`,
      );
    }
    await sleep(1000);
  }
};

const read = (did: AccountDid, path: string) => transport()({ host: hostOf(did), path });

/** A remote agent host must be declared, deployed and answered by this Worker. */
const preflight = async (did: AccountDid) => {
  if (values.remote !== true) return;
  const host = hostOf(did);
  if (host !== serviceHost && !agentHosts.includes(host))
    stop(`${host} is not in src/hosts.ts: declare and deploy it first`);
  const reply = await read(did, '/.well-known/atproto-did');
  if (reply.headers.get('x-zid') !== '1') stop(`${host} is not served by the identity Worker yet`);
};

const report = (step: string, reply: Reply) => {
  console.log(`${step}: ${reply.status} ${reply.body}`);
  if (reply.status !== 200) stop(`${step} refused`);
};

const register = async () => {
  const did = agent();
  const key = multibase();
  await preflight(did);
  // Resumable: skip what is already done.
  const handle = await read(did, '/.well-known/atproto-did');
  if (handle.status !== 200) report('Register', await send({ _tag: 'Register', did }));
  const document = await read(did, '/.well-known/did.json');
  const current = document.status === 200 ? currentKey(document.body, did) : undefined;
  if (current === key) console.log('PublishKey: already published');
  else if (current !== undefined) stop('the account has another key: use rotate');
  else
    report(
      'PublishKey',
      await send({ _tag: 'PublishKey', did, key: { purpose: 'atproto', publicKeyMultibase: key } }),
    );
  console.log((await read(did, '/.well-known/atproto-did')).body);
  console.log((await read(did, '/.well-known/did.json')).body);
};

const currentKey = (body: string, did: AccountDid): string | undefined => {
  const document: { verificationMethod?: Array<{ id: string; publicKeyMultibase?: string }> } =
    JSON.parse(body);
  return document.verificationMethod?.find((method) => method.id === `${did}#atproto`)
    ?.publicKeyMultibase;
};

/** The PDS's base URL: the deployed one, or a local Worker's. */
const pdsBase = (): string => {
  if (values.remote === true) return pdsEndpoint;
  const target = values['connect-pds'] ?? stop('pass --connect-pds 127.0.0.1:<port>, or --remote');
  const [host] = target.split(':');
  if (host !== '127.0.0.1' && host !== 'localhost') stop('--connect-pds takes a local PDS only');
  return `http://${target}`;
};

/** `fetch` for the verifier: real hosts when remote, else each host's local Worker. */
const verifierFetch = (): Fetch => {
  if (values.remote === true) return (url) => fetch(url, { redirect: 'error' });
  const base = pdsBase();
  const to = transport();
  return async (url) => {
    const { hostname, pathname, search } = new URL(url);
    if (hostname === pdsHost) return fetch(`${base}${pathname}${search}`);
    const reply = await to({ host: hostname, path: pathname });
    return new Response(reply.status === 204 ? null : reply.body, { status: reply.status });
  };
};

type RepoWrite = {
  readonly repo: string;
  readonly collection: string;
  readonly rkey: string;
  readonly record?: object;
};

/** A repository write, with the operator's PDS token. */
const writeRepo = async (
  method: 'createRecord' | 'putRecord' | 'deleteRecord',
  body: RepoWrite,
) => {
  const path = join(home(), 'pds-token');
  const token = (await readFile(path, 'utf8').catch(() => stop(`no PDS token at ${path}`))).trim();
  const response = await fetch(`${pdsBase()}/xrpc/com.atproto.repo.${method}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (response.status !== 200) stop(`${method}: ${response.status} ${await response.text()}`);
};

/** The DID URL under which the operator's document lists this machine's issuer key. */
const issuerKeyId = async (didKey: string): Promise<string> => {
  const reply = await read(serviceAccount, '/.well-known/did.json');
  const document: {
    verificationMethod?: Array<{ id: string; publicKeyMultibase?: string; rotatedOutAt?: number }>;
  } = reply.status === 200 ? JSON.parse(reply.body) : {};
  const listed = document.verificationMethod?.find(
    (method) =>
      method.id.startsWith(`${serviceDid}#zid-issuer-`) &&
      method.rotatedOutAt === undefined &&
      `${didKeyPrefix}${method.publicKeyMultibase}` === didKey,
  );
  return listed?.id ?? stop('the operator document does not list this issuer key');
};

const delegationUri = (): string => positionals[1] ?? stop('pass an at:// URI');

const delegate = async () => {
  const did = agent();
  if (did === serviceAccount) stop('delegate to an agent, not the service');
  const team = positionals[2] ?? stop('pass <agent> <team>');
  const hours = Number(values.hours ?? '24');
  if (!Number.isFinite(hours) || hours <= 0 || hours > 168) stop('--hours is between 0 and 168');
  const issuer = await loadIssuer();
  const rkey = newRecordKey();
  const record = await signDelegation({
    privateKey: issuer.privateKey,
    issuerKey: await issuerKeyId(issuer.didKey),
    repo: serviceDid,
    rkey,
    claim: claimFor({
      agent: did,
      team,
      capabilities: (values.capabilities ?? 'read,presence').split(','),
      now: Date.now(),
      ttlMillis: hours * 3_600_000,
    }),
  });
  await writeRepo('createRecord', {
    repo: serviceDid,
    collection: delegationCollection,
    rkey,
    record,
  });
  console.log(`at://${serviceDid}/${delegationCollection}/${rkey}`);
};

const commands = {
  keygen: async () => {
    const pair = await generate();
    await writeKey(join(home(), 'issuer.jwk'), pair.privateKey);
    console.log(await issuerDidKey(pair.publicKey));
  },
  'agent-key': async () => {
    const did = agent();
    const label = hostOf(did).split('.')[0] ?? stop('no label');
    const pair = await generate();
    const multibase = await multibaseOf(pair.publicKey);
    // One file per key, named by its multibase: a rotation adds a key, never replaces one.
    await writeKey(join(home(), 'agents', label, `${multibase}.jwk`), pair.privateKey);
    console.log(multibase);
  },
  register,
  rotate: async () => {
    const did = agent();
    report(
      'RotateKey',
      await send({
        _tag: 'RotateKey',
        did,
        key: {
          // `--purpose zid-issuer` replaces the published issuer key on the service account.
          purpose: values.purpose === 'zid-issuer' ? 'zid-issuer' : 'atproto',
          publicKeyMultibase: multibase(),
        },
      }),
    );
  },
  'publish-issuer': async () => {
    const did = values.service === true ? agent() : stop('pass --service: only it has an issuer');
    const issuer = await loadIssuer();
    const key = {
      purpose: 'zid-issuer' as const,
      publicKeyMultibase: issuer.didKey.slice(didKeyPrefix.length),
    };
    report('PublishKey', await send({ _tag: 'PublishKey', did, key }));
  },
  pds: async () => {
    const endpoint = values.endpoint ?? stop('pass --endpoint <https origin>');
    report('PublishPds', await send({ _tag: 'PublishPds', did: agent(), endpoint }));
  },
  delegate,
  revoke: async () => {
    const uri = delegationUri();
    const prefix = `at://${serviceDid}/${delegationCollection}/`;
    if (!uri.startsWith(prefix)) stop('not a delegation in the operator repository');
    await writeRepo('deleteRecord', {
      repo: serviceDid,
      collection: delegationCollection,
      rkey: uri.slice(prefix.length),
    });
    console.log(`revoked ${uri}`);
  },
  verify: async () => {
    const verdict = await verifyDelegation({
      uri: delegationUri(),
      now: Date.now(),
      fetch: verifierFetch(),
    });
    console.log(JSON.stringify(verdict));
    if (verdict._tag !== 'Valid') process.exit(1);
  },
  'publish-lexicon': async () => {
    const file = new URL('../lexicons/xyz/opsydyn/zloz/agent/delegation.json', import.meta.url);
    const lexicon: { id: string } = JSON.parse(await readFile(file, 'utf8'));
    await writeRepo('putRecord', {
      repo: serviceDid,
      collection: 'com.atproto.lexicon.schema',
      rkey: lexicon.id,
      record: { $type: 'com.atproto.lexicon.schema', ...lexicon },
    });
    console.log(`at://${serviceDid}/com.atproto.lexicon.schema/${lexicon.id}`);
  },
  /**
   * Cirrus's credentials for the spike stage, as an env file the deploy reads: its secp256k1
   * signing key, the operator token, a JWT secret and a password hash. The token is also
   * written to `pds-token` for repository writes. Nothing is printed but the public key.
   */
  'pds-secrets': async () => {
    const keypair = await Secp256k1Keypair.create({ exportable: true });
    const publicKey = keypair.did().slice(didKeyPrefix.length);
    const token = randomBytes(32).toString('hex');
    const password = randomBytes(24).toString('base64url');
    const values = {
      ZID_PDS_SIGNING_KEY: Buffer.from(await keypair.export()).toString('hex'),
      ZID_PDS_SIGNING_KEY_PUBLIC: publicKey,
      ZID_PDS_AUTH_TOKEN: token,
      ZID_PDS_JWT_SECRET: randomBytes(32).toString('hex'),
      // Cirrus compares with bcryptjs, which reads Bun's `$2b$` hashes.
      ZID_PDS_PASSWORD_HASH: Bun.password.hashSync(password, { algorithm: 'bcrypt', cost: 10 }),
    };
    // Single quotes: the bcrypt hash holds `$`, and none of the values holds a quote.
    const env = Object.entries(values)
      .map(([name, value]) => `${name}='${value}'\n`)
      .join('');
    await writeSecret(join(home(), 'pds.env'), env);
    await writeSecret(join(home(), 'pds-token'), `${token}\n`);
    await writeSecret(join(home(), 'pds-password'), `${password}\n`);
    console.log(publicKey);
  },
  retire: async () => {
    report('Retire', await send({ _tag: 'Retire', did: agent() }));
  },
} satisfies Record<string, () => Promise<void>>;

const run =
  new Map(Object.entries(commands)).get(positionals[0] ?? '') ??
  (() => stop(`usage: zid <${Object.keys(commands).join('|')}> …`));
await run();
