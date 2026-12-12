import { describe, expect, test } from 'bun:test';

import { formatMultikey, parseMultikey, verifySignature } from '@atproto/crypto';
import { Result } from 'effect';

import {
  base58btc,
  curveOrder,
  decodeP256Multikey,
  didKeyPrefix,
  encodeP256Multikey,
  importP256Multikey,
  isLowS,
  multikeyPattern,
  signLowS,
  toLowS,
} from '../src/multikey';

const generate = () =>
  crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);

const rawPublic = async (key: CryptoKey) =>
  new Uint8Array(await crypto.subtle.exportKey('raw', key));

const toBig = (bytes: Uint8Array) => BigInt(`0x${Buffer.from(bytes).toString('hex')}`);

describe('P-256 multikeys', () => {
  test('round-trips WebCrypto keys, in the same form atproto writes', async () => {
    for (let round = 0; round < 16; round += 1) {
      const pair = await generate();
      const raw = await rawPublic(pair.publicKey);
      const multibase = Result.getOrThrow(encodeP256Multikey(raw));
      expect(multibase).toMatch(multikeyPattern);
      expect(multibase).toHaveLength(49);
      expect(decodeP256Multikey(multibase)).toEqual(Result.succeed(raw));
      // atproto's own encoder stores the compressed point the same way.
      const parsed = parseMultikey(multibase);
      expect(parsed.jwtAlg).toBe('ES256');
      expect(formatMultikey('ES256', parsed.keyBytes)).toBe(multibase);
    }
  });

  test.each([
    ['', 'empty'],
    ['zQ3shokFTS3brHcDQrn82RUDfCZESWL1ZdCEJwekUDPQiYBme', 'a secp256k1 key'],
    [`zDn${'1'.repeat(46)}`, 'not a multikey'],
    ['zDnaerDaTF5BXEavCrfRZEk316dpbLsfPDZ3WJ5hRTPFU21699', 'too long'],
    ['zDnaerDaTF5BXEavCrfRZEk316dpbLsfPDZ3WJ5hRTPFU216l', 'outside the alphabet'],
  ])('refuses %p (%s)', (multibase) => {
    expect(Result.isFailure(decodeP256Multikey(multibase))).toBe(true);
  });

  test('refuses an x coordinate that has no point on the curve', () => {
    // About half of all x have no point; small ones are enough to find one.
    const refusals = Array.from({ length: 16 }, (_, index) => {
      const bytes = new Uint8Array(35);
      bytes.set([0x80, 0x24, 0x02]);
      bytes[34] = index + 1;
      return decodeP256Multikey(`z${base58btc.encode(bytes)}`);
    }).filter(Result.isFailure);
    expect(refusals.length).toBeGreaterThan(0);
    for (const refusal of refusals) expect(refusal.failure.reason).toBe('not a point on P-256');
  });
});

describe('low-S signatures', () => {
  test('every signature is low-S, verifies in WebCrypto and in @atproto/crypto', async () => {
    const pair = await generate();
    const multibase = Result.getOrThrow(encodeP256Multikey(await rawPublic(pair.publicKey)));
    const verifier = await importP256Multikey(multibase);
    expect(verifier).toBeDefined();
    for (let round = 0; round < 24; round += 1) {
      const message = new TextEncoder().encode(`message ${round}`);
      const signature = await signLowS(pair.privateKey, message);
      expect(isLowS(signature)).toBe(true);
      expect(
        // SAFETY: `verifier` was asserted defined above.
        await crypto.subtle.verify(
          { name: 'ECDSA', hash: 'SHA-256' },
          verifier as CryptoKey,
          signature,
          message,
        ),
      ).toBe(true);
      expect(await verifySignature(`${didKeyPrefix}${multibase}`, message, signature)).toBe(true);
    }
  });

  test('atproto refuses the high-S twin of a valid signature; WebCrypto accepts it', async () => {
    const pair = await generate();
    const multibase = Result.getOrThrow(encodeP256Multikey(await rawPublic(pair.publicKey)));
    const message = new TextEncoder().encode('malleable');
    const low = await signLowS(pair.privateKey, message);
    const high = Uint8Array.from([
      ...low.subarray(0, 32),
      ...Buffer.from((curveOrder - toBig(low.subarray(32))).toString(16).padStart(64, '0'), 'hex'),
    ]);
    expect(isLowS(high)).toBe(false);
    expect(toLowS(high)).toEqual(low);
    const didKey = `${didKeyPrefix}${multibase}`;
    expect(await verifySignature(didKey, message, high)).toBe(false);
    expect(await verifySignature(didKey, message, low)).toBe(true);
    expect(
      await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, high, message),
    ).toBe(true);
  });
});
