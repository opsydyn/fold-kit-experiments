import { describe, expect, test } from 'bun:test';

import * as Kernel from '@alchemy.run/domain/Kernel';
import { DateTime, Effect } from 'effect';

import { documentFor, handleDid } from '../src/document';
import {
  Account,
  IdentityModel,
  IdentityRecord,
  PublishKey,
  Register,
  Retire,
  RotateKey,
} from '../src/model';
import { hostOf, serviceAccount } from '../src/names';
import { atprotoKey, did, inMemory, newKeyPair } from './support';

const refusal = <A, E extends { readonly _tag: string }, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.match({ onFailure: (error) => error._tag, onSuccess: () => 'accepted' }));

describe('the identity model', () => {
  test('its definitions build a kernel', async () => {
    await Effect.runPromise(Kernel.make(IdentityModel.definitions));
  });

  test('register, publish, rotate and retire, as the aggregate and the View see them', async () => {
    const scribe = did('scribe');
    const first = await newKeyPair();
    const second = await newKeyPair();
    await Effect.runPromise(
      Effect.gen(function* () {
        const accounts = yield* Account;
        const records = yield* IdentityRecord;
        yield* accounts.send(new Register({ did: scribe }));
        expect(yield* accounts.get(scribe)).toEqual({
          status: 'active',
          handle: hostOf(scribe),
          keys: [],
        });
        yield* accounts.send(new PublishKey({ did: scribe, key: atprotoKey(first.multibase) }));
        const before = DateTime.toEpochMillis(yield* DateTime.now);
        const rotated = yield* accounts.send(
          new RotateKey({ did: scribe, key: atprotoKey(second.multibase) }),
        );
        const after = DateTime.toEpochMillis(yield* DateTime.now);
        const state = yield* accounts.get(scribe);
        expect(state.keys.map((key) => [key.version, key.publicKeyMultibase])).toEqual([
          [1, first.multibase],
          [2, second.multibase],
        ]);
        const rotatedOutAt = state.keys[0]?.rotatedOutAt ?? 0;
        expect(rotatedOutAt).toBeGreaterThanOrEqual(before);
        expect(rotatedOutAt).toBeLessThanOrEqual(after);
        expect(state.keys[1]?.rotatedOutAt).toBeNull();

        // The View folds the same events with the same functions.
        const snapshot = yield* records.snapshot(Account.ref(scribe), { atLeast: rotated });
        expect(snapshot.state).toEqual(state);
        expect(handleDid(hostOf(scribe), scribe, state)).toBe(scribe);

        const retired = yield* accounts.send(new Retire({ did: scribe }));
        const gone = (yield* records.snapshot(Account.ref(scribe), { atLeast: retired })).state;
        expect(gone?.status).toBe('retired');
        expect(gone?.handle).toBeNull();
        expect(gone?.keys.every((key) => key.rotatedOutAt !== null)).toBe(true);
        expect(handleDid(hostOf(scribe), scribe, gone!)).toBeNull();
        const document = documentFor(scribe, gone!);
        expect(document?.alsoKnownAs).toEqual([]);
        expect(document?.verificationMethod.map((method) => method.id)).toEqual([
          `${scribe}#atproto-1`,
          `${scribe}#atproto-2`,
        ]);
      }).pipe(Effect.provide(inMemory()), Effect.scoped),
    );
  }, 30_000);

  test('refusals', async () => {
    const scribe = did('scribe');
    const unknown = did('nobody');
    const { multibase } = await newKeyPair();
    const other = await newKeyPair();
    await Effect.runPromise(
      Effect.gen(function* () {
        const accounts = yield* Account;
        const send = (command: Parameters<typeof accounts.send>[0]) =>
          refusal(accounts.send(command));
        expect(yield* send(new PublishKey({ did: unknown, key: atprotoKey(multibase) }))).toBe(
          'UnknownAccount',
        );
        expect(yield* send(new Retire({ did: unknown }))).toBe('UnknownAccount');
        expect(yield* send(new Register({ did: scribe }))).toBe('accepted');
        expect(yield* send(new Register({ did: scribe }))).toBe('AccountExists');
        expect(yield* send(new RotateKey({ did: scribe, key: atprotoKey(multibase) }))).toBe(
          'NoCurrentKey',
        );
        expect(yield* send(new PublishKey({ did: scribe, key: atprotoKey(multibase) }))).toBe(
          'accepted',
        );
        expect(yield* send(new PublishKey({ did: scribe, key: atprotoKey(other.multibase) }))).toBe(
          'KeyPurposeConflict',
        );
        // The current key, and later a rotated-out one, can never come back.
        expect(yield* send(new RotateKey({ did: scribe, key: atprotoKey(multibase) }))).toBe(
          'KeyReused',
        );
        expect(yield* send(new RotateKey({ did: scribe, key: atprotoKey(other.multibase) }))).toBe(
          'accepted',
        );
        expect(yield* send(new RotateKey({ did: scribe, key: atprotoKey(multibase) }))).toBe(
          'KeyReused',
        );
        // A pattern-valid multibase that is not a point on P-256.
        expect(
          yield* send(
            new RotateKey({
              did: scribe,
              key: atprotoKey(`zDn${'1'.repeat(46)}`),
            }),
          ),
        ).toBe('InvalidKey');
        expect(yield* send(new Retire({ did: scribe }))).toBe('accepted');
        // Retired: never registered again, never written.
        expect(yield* send(new Register({ did: scribe }))).toBe('Retired');
        expect(yield* send(new Retire({ did: scribe }))).toBe('Retired');
        expect(
          yield* send(
            new PublishKey({
              did: scribe,
              key: atprotoKey((yield* Effect.promise(newKeyPair)).multibase),
            }),
          ),
        ).toBe('Retired');
      }).pipe(Effect.provide(inMemory()), Effect.scoped),
    );
  }, 30_000);

  test('a command id applies once: the same receipt, and no second change', async () => {
    const scribe = did('scribe');
    const { multibase } = await newKeyPair();
    await Effect.runPromise(
      Effect.gen(function* () {
        const accounts = yield* Account;
        yield* accounts.send(new Register({ did: scribe }));
        const command = new PublishKey({ did: scribe, key: atprotoKey(multibase) });
        const first = yield* accounts.send(command, { commandId: 'digest-1' });
        const again = yield* accounts.send(command, { commandId: 'digest-1' });
        expect(again).toEqual(first);
        expect((yield* accounts.get(scribe)).keys).toHaveLength(1);
        const reused = yield* refusal(
          accounts.send(new Retire({ did: scribe }), { commandId: 'digest-1' }),
        );
        expect(reused).toBe('CommandIdReused');
        expect((yield* accounts.get(scribe)).status).toBe('active');
      }).pipe(Effect.provide(inMemory()), Effect.scoped),
    );
  }, 30_000);

  test('the service DID is an account like any other', async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const accounts = yield* Account;
        yield* accounts.send(new Register({ did: serviceAccount }));
        expect((yield* accounts.get(serviceAccount)).handle).toBe('zid.opsydyn.xyz');
      }).pipe(Effect.provide(inMemory()), Effect.scoped),
    );
  }, 30_000);
});
