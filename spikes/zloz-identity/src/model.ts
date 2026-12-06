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

import {
  decodeP256Multikey,
  isSecp256k1Multikey,
  multikeyPattern,
  secp256k1MultikeyPattern,
} from './multikey';
import { AccountDid, hostOf, serviceAccount } from './names';

/** A P-256 multikey, or a secp256k1 one, which a PDS such as Cirrus signs with. */
export const Multibase = Schema.Union([
  Schema.String.check(Schema.isPattern(multikeyPattern)),
  Schema.String.check(Schema.isPattern(secp256k1MultikeyPattern)),
]);

/**
 * What a key is for. `atproto` signs the account's repository and its atproto requests.
 * `zid-issuer` is the issuer's public key, published on the service account so anyone can
 * verify a delegation's issuer signature; it is always P-256.
 */
export const Purpose = Schema.Literals(['atproto', 'zid-issuer']);

export const Key = Schema.Struct({
  purpose: Purpose,
  publicKeyMultibase: Multibase,
});
export type Key = typeof Key.Type;

/** A PDS endpoint: an `https` origin and nothing else. */
export const isPdsEndpoint = (text: string): boolean => {
  if (text.length > 256 || !URL.canParse(text)) return false;
  const url = new URL(text);
  return url.protocol === 'https:' && url.origin === text && url.username === '';
};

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
  /** The account's PDS, once published. Absent in records written before phase B. */
  pds: Schema.optionalKey(Schema.String),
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
/** Only the service account publishes the issuer's key. */
export class PurposeNotAllowed extends Domain.Rejection('PurposeNotAllowed') {}
export class InvalidEndpoint extends Domain.Rejection('InvalidEndpoint') {}
export class PdsUnchanged extends Domain.Rejection('PdsUnchanged') {}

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
export class PdsPublished extends Domain.Event('PdsPublished', { endpoint: Schema.String }) {}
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
  rejects: [UnknownAccount, Retired, KeyPurposeConflict, KeyReused, InvalidKey, PurposeNotAllowed],
}) {}

export class RotateKey extends Domain.Command('RotateKey', {
  input: keyInput,
  events: [KeyRotated],
  rejects: [UnknownAccount, Retired, NoCurrentKey, KeyReused, InvalidKey, PurposeNotAllowed],
}) {}

/** Names the account's PDS in its DID document. Sent again, it moves the account. */
export class PublishPds extends Domain.Command('PublishPds', {
  input: { did: AccountDid, endpoint: Schema.String },
  events: [PdsPublished],
  rejects: [UnknownAccount, Retired, InvalidEndpoint, PdsUnchanged],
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
  PdsPublished: (state: AccountState, event: { readonly endpoint: string }): AccountState => ({
    ...state,
    pds: event.endpoint,
  }),
  // A retired account keeps no PDS: nothing is published for it any more.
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

const onCurve = (key: Key): boolean =>
  Result.isSuccess(decodeP256Multikey(key.publicKeyMultibase)) ||
  // The issuer signs with WebCrypto, which has no secp256k1.
  (key.purpose === 'atproto' && isSecp256k1Multikey(key.publicKeyMultibase));

const keyRefusal = (state: AccountState, key: Key, did: AccountDid) => {
  if (key.purpose === 'zid-issuer' && did !== serviceAccount) return new PurposeNotAllowed();
  if (!onCurve(key)) return new InvalidKey();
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
  commands: [Register, PublishKey, RotateKey, PublishPds, Retire],
  keyOf: (command) => command.did,
  decide: {
    Register: (state, command) =>
      state.status === 'active'
        ? new AccountExists()
        : state.status === 'retired'
          ? new Retired()
          : [new Registered({ handle: hostOf(command.did) })],
    PublishKey: (state, { key, did }) =>
      writable(state) ??
      keyRefusal(state, key, did) ??
      (hasCurrent(state, key.purpose)
        ? new KeyPurposeConflict()
        : [new KeyPublished({ ...key, version: nextVersion(state) })]),
    RotateKey: (state, { key, did }, ctx) =>
      writable(state) ??
      keyRefusal(state, key, did) ??
      (hasCurrent(state, key.purpose)
        ? [
            new KeyRotated({
              ...key,
              version: nextVersion(state),
              rotatedOutAt: DateTime.toEpochMillis(ctx.now),
            }),
          ]
        : new NoCurrentKey()),
    PublishPds: (state, { endpoint }) =>
      writable(state) ??
      (isPdsEndpoint(endpoint)
        ? state.pds === endpoint
          ? new PdsUnchanged()
          : [new PdsPublished({ endpoint })]
        : new InvalidEndpoint()),
    Retire: (state, _command, ctx) =>
      writable(state) ?? [new AccountRetired({ retiredAt: DateTime.toEpochMillis(ctx.now) })],
  },
  evolve: {
    Registered: (state, event) => fold.Registered(state, event),
    KeyPublished: (state, event) => fold.KeyPublished(state, event),
    KeyRotated: (state, event) => fold.KeyRotated(state, event),
    PdsPublished: (state, event) => fold.PdsPublished(state, event),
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
    PdsPublished: (state, event) => fold.PdsPublished(state, event),
    AccountRetired: (state, event) => fold.AccountRetired(state, event),
  },
}) {}

/** The model name is permanent: it names the Durable Object class `ZidIdentityV1.Domain`. */
export class IdentityModel extends Domain.Model('ZidIdentityV1', {
  aggregates: [Account],
  views: [IdentityRecord],
}) {}
