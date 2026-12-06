/**
 * The signed admin command, as the operator CLI writes it and the Worker reads it.
 *
 * The scheme follows Rat King's `apps/ratking-sh/src/identity/admin.ts`
 * (joelhooks/rat-king@02065c35, MIT): an ES256 signature over a payload carrying an
 * audience, an issuer, a validity window of at most five minutes and a nonce. Differences:
 *
 * - The signed bytes carry a domain prefix, so a signature made for anything else never
 *   verifies here.
 * - The audience names the stage, so a command signed for local workerd never applies to
 *   the spike stage.
 * - Signatures are low-S, as atproto's are.
 */
import { Schema } from 'effect';

import { Key } from './model';

export const adminContext = 'opsydyn.zid.admin.v1\0';
export const maxBodyBytes = 8 * 1024;
export const maxWindowMillis = 5 * 60 * 1000;
export const clockSkewMillis = 30 * 1000;

/** The audience of a stage's admin endpoint. */
export const audienceFor = (stage: string): string => `did:web:zid.opsydyn.xyz#${stage}`;

const Did = Schema.String.check(Schema.isMaxLength(256));

/** What a command asks for. The DID is checked against the naming rules after the signature. */
export const Mutation = Schema.TaggedUnion({
  Register: { did: Did },
  PublishKey: { did: Did, key: Key },
  RotateKey: { did: Did, key: Key },
  PublishPds: { did: Did, endpoint: Schema.String.check(Schema.isMaxLength(256)) },
  Retire: { did: Did },
});
export type Mutation = typeof Mutation.Type;

/**
 * The signed payload. `v` and `audience` are plain values here and checked after decoding,
 * so a command for another version or stage is refused as unauthorized, not malformed.
 */
export const Payload = Schema.Struct({
  v: Schema.Int,
  audience: Schema.String.check(Schema.isMaxLength(256)),
  issuer: Schema.String.check(Schema.isMaxLength(256)),
  issuedAt: Schema.Int,
  expiresAt: Schema.Int,
  nonce: Schema.String.check(Schema.isPattern(/^[0-9a-f]{32}$/)),
  command: Mutation,
});
export type Payload = typeof Payload.Type;

export const PayloadJson = Schema.fromJsonString(Payload);

/** The request body: the payload exactly as signed, and its 64-byte signature in base64url. */
export const Signed = Schema.fromJsonString(
  Schema.Struct({
    payload: Schema.String.check(Schema.isMaxLength(maxBodyBytes)),
    signature: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{86}$/)),
  }),
);
export type Signed = typeof Signed.Type;

export const strict = { onExcessProperty: 'error' } as const;

/** The bytes a signature covers: the context prefix, then the payload text. */
export const adminBytes = (payload: string): Uint8Array<ArrayBuffer> =>
  new TextEncoder().encode(`${adminContext}${payload}`);

export const toBase64Url = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url');

export const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(Buffer.from(text, 'base64url'));

/** The command id: the digest of the signed bytes, so a resent body replays, never repeats. */
export const commandIdFor = async (payload: string): Promise<string> =>
  Buffer.from(await crypto.subtle.digest('SHA-256', adminBytes(payload))).toString('hex');
