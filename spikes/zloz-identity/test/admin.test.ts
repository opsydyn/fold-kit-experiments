import { describe, expect, test } from 'bun:test';

import { Effect, Result, Schema } from 'effect';

import { issuerDidKey, payloadFor, signPayload, signText } from '../cli/sign';
import { pinIssuer, verifyAdmin, type IssuerPin } from '../src/admin';
import { Signed, adminBytes, audienceFor, commandIdFor, toBase64Url } from '../src/admin-wire';
import { Register, RotateKey } from '../src/model';
import { curveOrder, signLowS } from '../src/multikey';
import { atprotoKey, did, newKeyPair } from './support';

const now = 1_800_000_000_000;
const audience = audienceFor('test');
const scribe = did('scribe');

const setup = async () => {
  const issuer = await newKeyPair();
  const didKey = await issuerDidKey(issuer.pair.publicKey);
  const pin = await pinIssuer(didKey);
  expect(pin).toBeDefined();
  return { issuer, didKey, pin };
};

/** The verified command, or the tag of the refusal. */
async function verdict(body: string, pin: IssuerPin | undefined) {
  const result = await Effect.runPromise(
    verifyAdmin({ body, issuer: pin, audience, now }).pipe(Effect.result),
  );
  return Result.isSuccess(result) ? result.success : result.failure._tag;
}

const register = { _tag: 'Register', did: scribe } as const;

/** A payload, possibly altered past what the schema allows. */
type Json =
  | string
  | number
  | boolean
  | null
  | ReadonlyArray<Json>
  | { readonly [key: string]: Json };
type Tampered = { readonly [field: string]: Json };

describe('signed admin commands', () => {
  test('a valid command verifies, with the payload digest as its command id', async () => {
    const { issuer, didKey, pin } = await setup();
    const payload = payloadFor({
      issuer: didKey,
      audience,
      command: register,
      now,
      ttlMillis: 60_000,
    });
    const body = await signPayload(issuer.pair.privateKey, payload);
    const result = await verdict(body, pin);
    expect(result).toEqual({
      commandId: await commandIdFor(Schema.decodeUnknownSync(Signed)(body).payload),
      command: new Register({ did: scribe }),
    });
  });

  test('key commands carry their key', async () => {
    const { issuer, didKey, pin } = await setup();
    const next = await newKeyPair();
    const command = { _tag: 'RotateKey', did: scribe, key: atprotoKey(next.multibase) } as const;
    const body = await signPayload(
      issuer.pair.privateKey,
      payloadFor({ issuer: didKey, audience, command, now, ttlMillis: 60_000 }),
    );
    expect(await verdict(body, pin)).toMatchObject({
      command: new RotateKey({ did: scribe, key: atprotoKey(next.multibase) }),
    });
  });

  test('refusals', async () => {
    const { issuer, didKey, pin } = await setup();
    const stranger = await newKeyPair();
    const base = payloadFor({
      issuer: didKey,
      audience,
      command: register,
      now,
      ttlMillis: 60_000,
    });
    // Malformed payloads on purpose: the signer signs whatever text it is given.
    const sign = (payload: Tampered, key = issuer.pair.privateKey) =>
      signText(key, JSON.stringify(payload));

    const good = await sign(base);
    const { payload: text, signature } = Schema.decodeUnknownSync(Signed)(good);

    const cases: Array<[string, string, IssuerPin | undefined, string]> = [
      ['no pin', good, undefined, 'AdminUnauthorized'],
      ['unsigned', JSON.stringify({ payload: text }), pin, 'AdminUnauthorized'],
      ['not JSON', 'register scribe', pin, 'AdminUnauthorized'],
      [
        'an extra envelope field',
        JSON.stringify({ payload: text, signature, note: 'x' }),
        pin,
        'AdminUnauthorized',
      ],
      [
        'a tampered payload',
        JSON.stringify({ payload: text.replace('scribe', 'scribf'), signature }),
        pin,
        'AdminUnauthorized',
      ],
      [
        'a stranger’s signature',
        await sign(base, stranger.pair.privateKey),
        pin,
        'AdminUnauthorized',
      ],
      [
        'the wrong issuer named',
        await sign({ ...base, issuer: 'did:key:zDnaeother' }),
        pin,
        'AdminUnauthorized',
      ],
      [
        'another stage',
        await sign({ ...base, audience: audienceFor('spike') }),
        pin,
        'AdminUnauthorized',
      ],
      ['another version', await sign({ ...base, v: 2 }), pin, 'AdminUnauthorized'],
      [
        'expired',
        await sign({ ...base, issuedAt: now - 120_000, expiresAt: now - 1 }),
        pin,
        'AdminUnauthorized',
      ],
      [
        'issued in the future',
        await sign({ ...base, issuedAt: now + 31_000, expiresAt: now + 90_000 }),
        pin,
        'AdminUnauthorized',
      ],
      [
        'a window over five minutes',
        await sign({ ...base, issuedAt: now - 1, expiresAt: now + 300_000 }),
        pin,
        'AdminUnauthorized',
      ],
      [
        'a window that ends before it starts',
        await sign({ ...base, issuedAt: now + 10, expiresAt: now + 5 }),
        pin,
        'AdminUnauthorized',
      ],
      ['an extra payload field', await sign({ ...base, extra: true }), pin, 'InvalidCommand'],
      ['a bad nonce', await sign({ ...base, nonce: 'not-hex' }), pin, 'InvalidCommand'],
      [
        'an unknown command',
        await sign({ ...base, command: { _tag: 'Delete', did: scribe } }),
        pin,
        'InvalidCommand',
      ],
      [
        'a DID off the registry',
        await sign({ ...base, command: { _tag: 'Register', did: 'did:web:zloz.opsydyn.xyz' } }),
        pin,
        'InvalidTarget',
      ],
      [
        'a body over 8 KiB',
        JSON.stringify({ payload: 'x'.repeat(9000), signature }),
        pin,
        'BodyTooLarge',
      ],
    ];
    for (const [name, body, issuerPin, expected] of cases) {
      expect([name, await verdict(body, issuerPin)]).toEqual([name, expected]);
    }
  });

  test('DER and high-S signatures are refused, though WebCrypto would accept high-S', async () => {
    const { issuer, didKey, pin } = await setup();
    const text = JSON.stringify(
      payloadFor({ issuer: didKey, audience, command: register, now, ttlMillis: 60_000 }),
    );
    const low = await signLowS(issuer.pair.privateKey, adminBytes(text));
    const s = BigInt(`0x${Buffer.from(low.subarray(32)).toString('hex')}`);
    const high = Uint8Array.from([
      ...low.subarray(0, 32),
      ...Buffer.from((curveOrder - s).toString(16).padStart(64, '0'), 'hex'),
    ]);
    expect(
      await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        issuer.pair.publicKey,
        high,
        adminBytes(text),
      ),
    ).toBe(true);
    const envelope = (signature: Uint8Array) =>
      JSON.stringify({ payload: text, signature: toBase64Url(signature) });
    expect(await verdict(envelope(high), pin)).toBe('AdminUnauthorized');
    expect(await verdict(envelope(new Uint8Array(70)), pin)).toBe('AdminUnauthorized');
    expect(await verdict(envelope(low), pin)).toMatchObject({
      command: new Register({ did: scribe }),
    });
  });

  test('a pin must be a P-256 did:key', async () => {
    expect(await pinIssuer(undefined)).toBeUndefined();
    expect(await pinIssuer('zDnaeqpH1Z5S6UzKt2y8CqH66N2xVEKBc9zCeDpkh2NiwAhGc')).toBeUndefined();
    expect(
      await pinIssuer('did:key:zQ3shokFTS3brHcDQrn82RUDfCZESWL1ZdCEJwekUDPQiYBme'),
    ).toBeUndefined();
    expect(await pinIssuer('{"kty":"EC","d":"secret"}')).toBeUndefined();
  });
});
