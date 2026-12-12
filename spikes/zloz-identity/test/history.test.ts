/**
 * Q3: a signature made before a rotation still verifies against its numbered key in the
 * current document, in WebCrypto and in `@atproto/crypto`, and new signatures use the new
 * key. Signatures are low-S, as atproto verifiers require.
 */
import { describe, expect, test } from 'bun:test';

import { verifySignature } from '@atproto/crypto';
import { didDocument } from '@atproto/identity';
import { Effect } from 'effect';

import { documentFor, type DidDocument } from '../src/document';
import { Account, IdentityRecord, PublishKey, Register, RotateKey } from '../src/model';
import { didKeyPrefix, importP256Multikey, signLowS } from '../src/multikey';
import { atprotoKey, did, inMemory, newKeyPair } from './support';

const keyOf = (document: DidDocument, fragment: string) =>
  document.verificationMethod.find((method) => method.id === `${document.id}#${fragment}`)
    ?.publicKeyMultibase;

/** Verifies as a third party would: by the key a fragment names in the document. */
const verifies = async (
  document: DidDocument,
  fragment: string,
  message: Uint8Array<ArrayBuffer>,
  signature: Uint8Array<ArrayBuffer>,
) => {
  const multibase = keyOf(document, fragment);
  if (multibase === undefined) return { webCrypto: false, atproto: false };
  const key = await importP256Multikey(multibase);
  return {
    webCrypto:
      key !== undefined &&
      (await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, signature, message)),
    atproto: await verifySignature(`${didKeyPrefix}${multibase}`, message, signature),
  };
};

describe('rotation keeps history verifiable', () => {
  test('an old signature verifies by its numbered key; new ones by the new key', async () => {
    const scribe = did('scribe');
    const v1 = await newKeyPair();
    const v2 = await newKeyPair();
    const before = new TextEncoder().encode('signed before the rotation');
    const after = new TextEncoder().encode('signed after the rotation');
    const oldSignature = await signLowS(v1.pair.privateKey, before);

    const document = await Effect.runPromise(
      Effect.gen(function* () {
        const accounts = yield* Account;
        const records = yield* IdentityRecord;
        yield* accounts.send(new Register({ did: scribe }));
        yield* accounts.send(new PublishKey({ did: scribe, key: atprotoKey(v1.multibase) }));
        const rotated = yield* accounts.send(
          new RotateKey({ did: scribe, key: atprotoKey(v2.multibase) }),
        );
        const record = (yield* records.snapshot(Account.ref(scribe), { atLeast: rotated })).state;
        return record === null ? null : documentFor(scribe, record);
      }).pipe(Effect.provide(inMemory()), Effect.scoped),
    );
    expect(document).not.toBeNull();
    if (document === null) return;

    // The document passes atproto's own validation.
    expect(didDocument.safeParse(document).success).toBe(true);
    expect(keyOf(document, 'atproto')).toBe(v2.multibase);
    expect(keyOf(document, 'atproto-1')).toBe(v1.multibase);
    expect(keyOf(document, 'atproto-2')).toBe(v2.multibase);
    const old = document.verificationMethod.find((method) => method.id.endsWith('#atproto-1'));
    expect(old?.rotatedOutAt).toBeGreaterThan(0);

    expect(await verifies(document, 'atproto-1', before, oldSignature)).toEqual({
      webCrypto: true,
      atproto: true,
    });
    // atproto resolvers read `#atproto`: the old signature no longer verifies there.
    expect(await verifies(document, 'atproto', before, oldSignature)).toEqual({
      webCrypto: false,
      atproto: false,
    });

    const newSignature = await signLowS(v2.pair.privateKey, after);
    for (const fragment of ['atproto', 'atproto-2']) {
      expect(await verifies(document, fragment, after, newSignature)).toEqual({
        webCrypto: true,
        atproto: true,
      });
    }
    expect(await verifies(document, 'atproto-1', after, newSignature)).toEqual({
      webCrypto: false,
      atproto: false,
    });
  }, 30_000);

  test("atproto's validator refuses an inline @context term, as Rat King writes one", () => {
    const document = {
      '@context': ['https://www.w3.org/ns/did/v1', { rotatedOutAt: 'https://example.com/#r' }],
      id: 'did:web:scribe--core--zid.opsydyn.xyz',
    };
    expect(didDocument.safeParse(document).success).toBe(false);
  });
});
