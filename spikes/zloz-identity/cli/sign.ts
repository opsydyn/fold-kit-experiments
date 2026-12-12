/**
 * Signing on the operator machine. The private key never leaves it: the Worker pins only
 * the public key, as a `did:key`.
 */
import { Result } from 'effect';

import { adminBytes, toBase64Url, type Mutation, type Payload } from '../src/admin-wire';
import { didKeyPrefix, encodeP256Multikey, signLowS } from '../src/multikey';

export const issuerDidKey = async (publicKey: CryptoKey): Promise<string> => {
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey));
  return `${didKeyPrefix}${Result.getOrThrow(encodeP256Multikey(raw))}`;
};

const nonce = (): string => Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('hex');

/** A payload for one command, valid from `now` for `ttlMillis`. */
export const payloadFor = (options: {
  readonly issuer: string;
  readonly audience: string;
  readonly command: Mutation;
  readonly now: number;
  readonly ttlMillis: number;
}): Payload => ({
  v: 1,
  audience: options.audience,
  issuer: options.issuer,
  issuedAt: options.now,
  expiresAt: options.now + options.ttlMillis,
  nonce: nonce(),
  command: options.command,
});

/** The request body for a payload text: the text exactly, and a low-S signature over it. */
export const signText = async (privateKey: CryptoKey, text: string): Promise<string> => {
  const signature = await signLowS(privateKey, adminBytes(text));
  return JSON.stringify({ payload: text, signature: toBase64Url(signature) });
};

export const signPayload = (privateKey: CryptoKey, payload: Payload): Promise<string> =>
  signText(privateKey, JSON.stringify(payload));
