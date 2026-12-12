/**
 * Phase B: the service account as the operator. Its document publishes the repository's
 * secp256k1 key, the issuer's key and the PDS, and `@atproto/identity` reads all three.
 */
import { describe, expect, test } from 'bun:test';

import { Secp256k1Keypair } from '@atproto/crypto';
import { IdResolver } from '@atproto/identity';
import { Effect } from 'effect';

import { documentFor } from '../src/document';
import {
  Account,
  IdentityRecord,
  initialAccount,
  isPdsEndpoint,
  PublishKey,
  PublishPds,
  Register,
  Retire,
} from '../src/model';
import { base58btc, didKeyPrefix, isSecp256k1Multikey } from '../src/multikey';
import { serviceAccount, serviceDid } from '../src/names';
import { atprotoKey, did, inMemory, newKeyPair } from './support';

const pds = 'https://zid-pds.opsydyn.xyz';
const issuerKey = (publicKeyMultibase: string) =>
  ({ purpose: 'zid-issuer', publicKeyMultibase }) as const;
const repositoryKey = async () =>
  (await Secp256k1Keypair.create()).did().slice(didKeyPrefix.length);

const refusal = <A, E extends { readonly _tag: string }, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.match({ onFailure: (error) => error._tag, onSuccess: () => 'accepted' }));

describe('secp256k1 multikeys', () => {
  test('accepts real keys and refuses near misses', async () => {
    const multibase = await repositoryKey();
    expect(isSecp256k1Multikey(multibase)).toBe(true);
    expect(isSecp256k1Multikey(multibase.slice(0, -1))).toBe(false);
    expect(isSecp256k1Multikey((await newKeyPair()).multibase)).toBe(false);
    // About half of all x values are on the curve: the check must tell them apart.
    const onCurve = Array.from({ length: 40 }, (_, index) => {
      const x = new Uint8Array(32);
      x[31] = index + 1;
      return isSecp256k1Multikey(`z${base58btc.encode(Uint8Array.from([0xe7, 0x01, 2, ...x]))}`);
    });
    expect(onCurve).toContain(true);
    expect(onCurve).toContain(false);
  });
});

describe('PDS endpoints', () => {
  test('an https origin and nothing else', () => {
    expect(isPdsEndpoint(pds)).toBe(true);
    const refused = [
      'http://zid-pds.opsydyn.xyz',
      `${pds}/`,
      `${pds}/xrpc`,
      `${pds}?a=1`,
      'https://user@zid-pds.opsydyn.xyz',
      'zid-pds.opsydyn.xyz',
      '',
    ];
    expect(refused.filter(isPdsEndpoint)).toEqual([]);
  });
});

describe('the operator account', () => {
  test('publishes the repository key, the issuer key and the PDS', async () => {
    const repository = await repositoryKey();
    const issuer = await newKeyPair();
    await Effect.runPromise(
      Effect.gen(function* () {
        const accounts = yield* Account;
        const records = yield* IdentityRecord;
        yield* accounts.send(new Register({ did: serviceAccount }));
        yield* accounts.send(new PublishKey({ did: serviceAccount, key: atprotoKey(repository) }));
        yield* accounts.send(
          new PublishKey({ did: serviceAccount, key: issuerKey(issuer.multibase) }),
        );
        const receipt = yield* accounts.send(
          new PublishPds({ did: serviceAccount, endpoint: pds }),
        );
        const { state } = yield* records.snapshot(Account.ref(serviceAccount), {
          atLeast: receipt,
        });
        expect(state).toEqual(yield* accounts.get(serviceAccount));

        const document = documentFor(serviceAccount, state ?? initialAccount);
        expect(document?.verificationMethod.map((method) => method.id)).toEqual([
          `${serviceDid}#atproto`,
          `${serviceDid}#atproto-1`,
          `${serviceDid}#zid-issuer-2`,
        ]);
        expect(document?.verificationMethod[2]?.publicKeyMultibase).toBe(issuer.multibase);
        expect(document?.service).toEqual([
          { id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: pds },
        ]);

        // atproto's own resolver reads the same document: phase A's had no PDS and was refused.
        const resolver = new IdResolver({
          fetch: () => Promise.resolve(Response.json(document)),
          timeout: 5000,
        });
        const data = yield* Effect.promise(() => resolver.did.resolveAtprotoData(serviceDid, true));
        expect(data).toEqual({
          did: serviceDid,
          signingKey: `${didKeyPrefix}${repository}`,
          handle: 'zid.opsydyn.xyz',
          pds,
        });

        // Moving the PDS is allowed; saying the same thing twice is not.
        const send = (command: Parameters<typeof accounts.send>[0]) =>
          refusal(accounts.send(command));
        expect(yield* send(new PublishPds({ did: serviceAccount, endpoint: pds }))).toBe(
          'PdsUnchanged',
        );
        expect(
          yield* send(new PublishPds({ did: serviceAccount, endpoint: 'https://other.example' })),
        ).toBe('accepted');

        // Retired: no PDS, no handle, every key rotated out.
        yield* accounts.send(new Retire({ did: serviceAccount }));
        const retired = documentFor(serviceAccount, yield* accounts.get(serviceAccount));
        expect(retired?.service).toBeUndefined();
        expect(retired?.alsoKnownAs).toEqual([]);
        expect(retired?.verificationMethod.every((method) => 'rotatedOutAt' in method)).toBe(true);
      }).pipe(Effect.provide(inMemory()), Effect.scoped),
    );
  }, 30_000);

  test('refusals', async () => {
    const scribe = did('scribe');
    const issuer = await newKeyPair();
    const repository = await repositoryKey();
    await Effect.runPromise(
      Effect.gen(function* () {
        const accounts = yield* Account;
        const send = (command: Parameters<typeof accounts.send>[0]) =>
          refusal(accounts.send(command));
        expect(yield* send(new PublishPds({ did: scribe, endpoint: pds }))).toBe('UnknownAccount');
        yield* accounts.send(new Register({ did: scribe }));
        yield* accounts.send(new Register({ did: serviceAccount }));
        // Only the service account has an issuer, and the issuer's key is P-256.
        expect(yield* send(new PublishKey({ did: scribe, key: issuerKey(issuer.multibase) }))).toBe(
          'PurposeNotAllowed',
        );
        expect(
          yield* send(new PublishKey({ did: serviceAccount, key: issuerKey(repository) })),
        ).toBe('InvalidKey');
        // An agent may hold a secp256k1 repository key too.
        expect(yield* send(new PublishKey({ did: scribe, key: atprotoKey(repository) }))).toBe(
          'accepted',
        );
        // One key, one account-wide version: never the same material for two purposes.
        expect(
          yield* send(new PublishKey({ did: serviceAccount, key: atprotoKey(issuer.multibase) })),
        ).toBe('accepted');
        expect(
          yield* send(new PublishKey({ did: serviceAccount, key: issuerKey(issuer.multibase) })),
        ).toBe('KeyReused');
        expect(
          yield* send(new PublishPds({ did: scribe, endpoint: 'http://zid-pds.opsydyn.xyz' })),
        ).toBe('InvalidEndpoint');
        expect(yield* send(new PublishPds({ did: scribe, endpoint: `${pds}/xrpc` }))).toBe(
          'InvalidEndpoint',
        );
        yield* accounts.send(new Retire({ did: scribe }));
        expect(yield* send(new PublishPds({ did: scribe, endpoint: pds }))).toBe('Retired');
      }).pipe(Effect.provide(inMemory()), Effect.scoped),
    );
  }, 30_000);
});
