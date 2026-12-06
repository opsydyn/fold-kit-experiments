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
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { Option, Result, Schema } from 'effect';

import { audienceFor, type Mutation } from '../src/admin-wire';
import { agentHosts } from '../src/hosts';
import {
  didKeyPrefix,
  encodeP256Multikey,
  multikeyPattern,
  secp256k1MultikeyPattern,
} from '../src/multikey';
import { agentDid, hostOf, serviceAccount, serviceHost, type AccountDid } from '../src/names';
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

const writeKey = async (path: string, key: CryptoKey) => {
  await refuseCheckout(path);
  const exists = await readFile(path).then(
    () => true,
    () => false,
  );
  if (exists) stop(`a key already exists at ${path}`);
  await writeFile(path, JSON.stringify(await crypto.subtle.exportKey('jwk', key)), {
    mode: 0o600,
    flag: 'wx',
  });
  await chmod(path, 0o600);
};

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
    service: { type: 'boolean' },
    endpoint: { type: 'string' },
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
        key: { purpose: 'atproto', publicKeyMultibase: multibase() },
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
  retire: async () => {
    report('Retire', await send({ _tag: 'Retire', did: agent() }));
  },
} satisfies Record<string, () => Promise<void>>;

const run =
  new Map(Object.entries(commands)).get(positionals[0] ?? '') ??
  (() => stop(`usage: zid <${Object.keys(commands).join('|')}> …`));
await run();
