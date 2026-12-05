/**
 * The identity registry: one `Account` per DID, keyed by the DID. Rat King's
 * `apps/ratking-sh/src/identity/account.ts` (joelhooks/rat-king@02065c35, MIT) is the
 * reference. Two differences:
 *
 * - The handle is the DID's hostname, set by `Registered` itself, so there is no separate
 *   handle aggregate and no window in which an account exists without its handle.
 * - Times come from the server clock in `decide` (`ctx.now`) and travel in the events, so
 *   the aggregate and the View fold the same facts with the same pure functions.
 *
 * Every refusal happens in `decide`; the folds accept every event, because a View that
 * fails a delivery stalls its key without saying so.
 */
/* oxlint-disable eslint/max-classes-per-file -- one aggregate contract: commands, events and rejections. */
import * as Domain from '@alchemy.run/domain';
import { DateTime, Result, Schema } from 'effect';

import { decodeP256Multikey, multikeyPattern } from './multikey';
import { AccountDid, hostOf } from './names';

export const Multibase = Schema.String.check(Schema.isPattern(multikeyPattern));

export const Key = Schema.Struct({
  purpose: Schema.Literal('atproto'),
  publicKeyMultibase: Multibase,
});
export type Key = typeof Key.Type;

export const PublishedKey = Schema.Struct({
  ...Key.fields,
  version: Schema.Int,
  /** Epoch milliseconds on the server clock; `null` while the key is current. */
  rotatedOutAt: Schema.NullOr(Schema.Int),
});
export type PublishedKey = typeof PublishedKey.Type;

export const AccountState = Schema.Struct({
  status: Schema.Literals(['unregistered', 'active', 'retired']),
  handle: Schema.NullOr(Schema.String),
  keys: Schema.Array(PublishedKey),
});
export type AccountState = typeof AccountState.Type;

export const initialAccount: AccountState = { status: 'unregistered', handle: null, keys: [] };

export class UnknownAccount extends Domain.Rejection('UnknownAccount') {}
export class AccountExists extends Domain.Rejection('AccountExists') {}
/** A retired DID is never registered again: its hostname is never reissued. */
export class Retired extends Domain.Rejection('Retired') {}
export class KeyPurposeConflict extends Domain.Rejection('KeyPurposeConflict') {}
export class NoCurrentKey extends Domain.Rejection('NoCurrentKey') {}
export class KeyReused extends Domain.Rejection('KeyReused') {}
export class InvalidKey extends Domain.Rejection('InvalidKey') {}

export class Registered extends Domain.Event('Registered', { handle: Schema.String }) {}
export class KeyPublished extends Domain.Event('KeyPublished', {
  ...Key.fields,
  version: Schema.Int,
}) {}
export class KeyRotated extends Domain.Event('KeyRotated', {
  ...Key.fields,
  version: Schema.Int,
  rotatedOutAt: Schema.Int,
}) {}
export class AccountRetired extends Domain.Event('AccountRetired', { retiredAt: Schema.Int }) {}

export class Register extends Domain.Command('Register', {
  input: { did: AccountDid },
  events: [Registered],
  rejects: [AccountExists, Retired],
}) {}

const keyInput = { did: AccountDid, key: Key };

export class PublishKey extends Domain.Command('PublishKey', {
  input: keyInput,
  events: [KeyPublished],
  rejects: [UnknownAccount, Retired, KeyPurposeConflict, KeyReused, InvalidKey],
}) {}

export class RotateKey extends Domain.Command('RotateKey', {
  input: keyInput,
  events: [KeyRotated],
  rejects: [UnknownAccount, Retired, NoCurrentKey, KeyReused, InvalidKey],
}) {}

export class Retire extends Domain.Command('Retire', {
  input: { did: AccountDid },
  events: [AccountRetired],
  rejects: [UnknownAccount, Retired],
}) {}

/** The pure folds, shared by the aggregate and the View so the two cannot drift. */
export const fold = {
  Registered: (state: AccountState, event: { readonly handle: string }): AccountState => ({
    ...state,
    status: 'active',
    handle: event.handle,
  }),
  KeyPublished: (state: AccountState, event: Key & { readonly version: number }): AccountState => ({
    ...state,
    keys: [
      ...state.keys,
      {
        purpose: event.purpose,
        publicKeyMultibase: event.publicKeyMultibase,
        version: event.version,
        rotatedOutAt: null,
      },
    ],
  }),
  KeyRotated: (
    state: AccountState,
    event: Key & { readonly version: number; readonly rotatedOutAt: number },
  ): AccountState =>
    fold.KeyPublished(
      {
        ...state,
        keys: state.keys.map((key) =>
          key.purpose === event.purpose && key.rotatedOutAt === null
            ? { ...key, rotatedOutAt: event.rotatedOutAt }
            : key,
        ),
      },
      event,
    ),
  AccountRetired: (state: AccountState, event: { readonly retiredAt: number }): AccountState => ({
    status: 'retired',
    handle: null,
    keys: state.keys.map((key) =>
      key.rotatedOutAt === null ? { ...key, rotatedOutAt: event.retiredAt } : key,
    ),
  }),
};

const writable = (state: AccountState) =>
  state.status === 'unregistered'
    ? new UnknownAccount()
    : state.status === 'retired'
      ? new Retired()
      : undefined;

const keyRefusal = (state: AccountState, key: Key) => {
  if (Result.isFailure(decodeP256Multikey(key.publicKeyMultibase))) return new InvalidKey();
  // Never again, on this account: a signature must name one key and one version.
  return state.keys.some((entry) => entry.publicKeyMultibase === key.publicKeyMultibase)
    ? new KeyReused()
    : undefined;
};

const hasCurrent = (state: AccountState, purpose: Key['purpose']) =>
  state.keys.some((entry) => entry.purpose === purpose && entry.rotatedOutAt === null);

const nextVersion = (state: AccountState) => state.keys.length + 1;

export class Account extends Domain.Aggregate('ZidAccountV1', {
  id: AccountDid,
  state: AccountState,
  initial: initialAccount,
  commands: [Register, PublishKey, RotateKey, Retire],
  keyOf: (command) => command.did,
  decide: {
    Register: (state, command) =>
      state.status === 'active'
        ? new AccountExists()
        : state.status === 'retired'
          ? new Retired()
          : [new Registered({ handle: hostOf(command.did) })],
    PublishKey: (state, { key }) =>
      writable(state) ??
      keyRefusal(state, key) ??
      (hasCurrent(state, key.purpose)
        ? new KeyPurposeConflict()
        : [new KeyPublished({ ...key, version: nextVersion(state) })]),
    RotateKey: (state, { key }, ctx) =>
      writable(state) ??
      keyRefusal(state, key) ??
      (hasCurrent(state, key.purpose)
        ? [
            new KeyRotated({
              ...key,
              version: nextVersion(state),
              rotatedOutAt: DateTime.toEpochMillis(ctx.now),
            }),
          ]
        : new NoCurrentKey()),
    Retire: (state, _command, ctx) =>
      writable(state) ?? [new AccountRetired({ retiredAt: DateTime.toEpochMillis(ctx.now) })],
  },
  evolve: {
    Registered: (state, event) => fold.Registered(state, event),
    KeyPublished: (state, event) => fold.KeyPublished(state, event),
    KeyRotated: (state, event) => fold.KeyRotated(state, event),
    AccountRetired: (state, event) => fold.AccountRetired(state, event),
  },
}) {}

/** What the Worker reads to serve a DID document and a handle. */
export class IdentityRecord extends Domain.View('ZidIdentityRecordV1', {
  from: [Account],
  key: Account,
  state: AccountState,
  initial: initialAccount,
  evolve: {
    Registered: (state, event) => fold.Registered(state, event),
    KeyPublished: (state, event) => fold.KeyPublished(state, event),
    KeyRotated: (state, event) => fold.KeyRotated(state, event),
    AccountRetired: (state, event) => fold.AccountRetired(state, event),
  },
}) {}

/** The model name is permanent: it names the Durable Object class `ZidIdentityV1.Domain`. */
export class IdentityModel extends Domain.Model('ZidIdentityV1', {
  aggregates: [Account],
  views: [IdentityRecord],
}) {}
