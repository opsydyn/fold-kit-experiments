/**
 * The identity Worker's routes, over web `Request` and `Response` so the same code runs in
 * workerd and in a Bun test. Hostnames decide everything: an unknown host is a 404.
 *
 * - `GET|HEAD /.well-known/did.json` on the service or an agent host: its DID document.
 * - `GET|HEAD /.well-known/atproto-did` on the same hosts: the DID, as plain text.
 * - `POST /admin` on `zid.opsydyn.xyz` only: a signed command.
 */
import type { ConsistencyTimeout } from '@alchemy.run/domain';
import { Effect, Match, Option, Result } from 'effect';

import { verifyAdmin, type AdminCommand, type IssuerPin, type Verified } from './admin';
import { maxBodyBytes } from './admin-wire';
import { contextUrl, documentFor, handleDid, zidContext } from './document';
import type { AccountState } from './model';
import { didForHost, serviceHost, type AccountDid } from './names';

/** What the routes need from the registry. */
export type Registry = {
  /** The View's record for a DID, `null` if it has none. */
  readonly record: (did: AccountDid) => Effect.Effect<AccountState | null, ConsistencyTimeout>;
  /** Applies a verified command under its command id. */
  readonly apply: (verified: Verified) => Effect.Effect<Applied>;
};

export type Applied =
  | { readonly _tag: 'Committed'; readonly stream: string; readonly version: number }
  | { readonly _tag: 'Refused'; readonly rejection: string }
  | { readonly _tag: 'Pending' };

export type RouteOptions = {
  readonly request: Request;
  readonly registry: Registry;
  readonly issuer: IssuerPin | undefined;
  readonly audience: string;
  readonly now: number;
};

const didPath = '/.well-known/did.json';
const handlePath = '/.well-known/atproto-did';
const adminPath = '/admin';
const contextPath = new URL(contextUrl).pathname;

const empty = (status: number, headers: Record<string, string> = {}) =>
  new Response(null, { status, headers });

type Answer = Readonly<Record<string, string | number>>;

const json = (status: number, body: Answer, headers?: Record<string, string>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });

const readable = (method: string) => method === 'GET' || method === 'HEAD';

/** The body as text, or `undefined` once it passes the limit. Reads no further than that. */
const readCapped = async (request: Request, limit: number): Promise<string | undefined> => {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > limit) return undefined;
  if (request.body === null) return '';
  const reader = request.body.getReader();
  const chunks: Array<Uint8Array> = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
};

/** The status for a refused command. */
export const rejectionStatus = (rejection: string): number =>
  rejection === 'UnknownAccount' ? 404 : 409;

const admin = Effect.fn('admin')(function* (options: RouteOptions) {
  const body = yield* Effect.promise(() => readCapped(options.request, maxBodyBytes));
  if (body === undefined) return json(413, { error: 'BodyTooLarge' });
  return yield* verifyAdmin({
    body,
    issuer: options.issuer,
    audience: options.audience,
    now: options.now,
  }).pipe(
    Effect.flatMap(options.registry.apply),
    Effect.map((applied) =>
      Match.valueTags(applied, {
        Committed: ({ stream, version }) => json(200, { stream, version }),
        Refused: ({ rejection }) => json(rejectionStatus(rejection), { error: rejection }),
        Pending: () => json(503, { error: 'Pending' }, { 'retry-after': '1' }),
      }),
    ),
    Effect.catchTags({
      AdminUnauthorized: () => Effect.succeed(json(401, { error: 'AdminUnauthorized' })),
      BodyTooLarge: () => Effect.succeed(json(413, { error: 'BodyTooLarge' })),
      InvalidCommand: () => Effect.succeed(json(400, { error: 'InvalidCommand' })),
      InvalidTarget: () => Effect.succeed(json(400, { error: 'InvalidTarget' })),
    }),
  );
});

export const routeIdentity = Effect.fn('routeIdentity')(function* (options: RouteOptions) {
  const { request, registry } = options;
  const url = new URL(request.url);
  const did = didForHost(url.hostname);
  if (Option.isNone(did)) return empty(404);
  const head = request.method === 'HEAD';

  if (url.pathname === contextPath && url.hostname === serviceHost) {
    if (!readable(request.method)) return empty(405, { allow: 'GET, HEAD' });
    return new Response(head ? null : JSON.stringify(zidContext), {
      status: 200,
      headers: { 'content-type': 'application/ld+json', 'cache-control': 'public, max-age=86400' },
    });
  }
  if (url.pathname === adminPath && url.hostname === serviceHost) {
    if (request.method !== 'POST') return empty(405, { allow: 'POST' });
    return yield* admin(options);
  }
  if (url.pathname !== didPath && url.pathname !== handlePath) return empty(404);
  if (!readable(request.method)) return empty(405, { allow: 'GET, HEAD' });

  const read = yield* Effect.result(registry.record(did.value));
  if (Result.isFailure(read)) return empty(503, { 'retry-after': '1' });
  const record = read.success;
  if (url.pathname === didPath) {
    const document = record === null ? null : documentFor(did.value, record);
    if (document === null) return empty(404);
    return new Response(head ? null : JSON.stringify(document), {
      status: 200,
      headers: {
        'content-type': 'application/did+ld+json',
        'cache-control': 'public, max-age=60',
      },
    });
  }
  const answer = record === null ? null : handleDid(url.hostname, did.value, record);
  if (answer === null) return empty(404);
  return new Response(head ? null : answer, {
    status: 200,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=60' },
  });
});

export type { AdminCommand };
