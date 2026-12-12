/**
 * Verifies a signed admin command against the pinned issuer and turns it into a Domain
 * command. Only the issuer's public key is here: the Worker has no way to sign.
 *
 * Checks, in order, each refusing with the first failure:
 * 1. The body is at most 8 KiB and is a `{ payload, signature }` envelope.
 * 2. The signature is 64 bytes, low-S, and verifies over the context prefix and payload.
 * 3. The payload decodes, strictly.
 * 4. Its version, audience and issuer are this stage's.
 * 5. It is inside its window: issued at most 30 s ahead, not expired, at most 5 minutes long.
 * 6. Its DID follows the naming rules.
 */
/* oxlint-disable eslint/max-classes-per-file -- the refusals are one closed set. */
import { Data, Effect, Match, Option, Result, Schema } from 'effect';

import {
  Payload,
  PayloadJson,
  Signed,
  adminBytes,
  clockSkewMillis,
  commandIdFor,
  fromBase64Url,
  maxBodyBytes,
  maxWindowMillis,
  strict,
  type Mutation,
} from './admin-wire';
import { PublishKey, PublishPds, Register, Retire, RotateKey } from './model';
import { didKeyPrefix, importP256Multikey, isLowS } from './multikey';
import { AccountDid } from './names';

/** No valid signature from the pinned issuer for this stage, now. */
export class AdminUnauthorized extends Data.TaggedError('AdminUnauthorized')<{
  readonly reason: string;
}> {}
export class BodyTooLarge extends Data.TaggedError('BodyTooLarge') {}
/** Signed by the issuer, but not a command this version understands. */
export class InvalidCommand extends Data.TaggedError('InvalidCommand') {}
/** Signed by the issuer, for a DID this registry never serves. */
export class InvalidTarget extends Data.TaggedError('InvalidTarget') {}

export type AdminRefused = AdminUnauthorized | BodyTooLarge | InvalidCommand | InvalidTarget;

export type IssuerPin = { readonly did: string; readonly key: CryptoKey };

/** The pinned issuer, from a `did:key:zDn…`; `undefined` refuses every admin command. */
export const pinIssuer = async (didKey: string | undefined): Promise<IssuerPin | undefined> => {
  if (didKey === undefined || !didKey.startsWith(didKeyPrefix)) return undefined;
  const key = await importP256Multikey(didKey.slice(didKeyPrefix.length));
  return key === undefined ? undefined : { did: didKey, key };
};

export type AdminCommand = Register | PublishKey | RotateKey | PublishPds | Retire;

export type Verified = { readonly commandId: string; readonly command: AdminCommand };

const unauthorized = (reason: string) => new AdminUnauthorized({ reason });

const toCommand = (mutation: Mutation, did: AccountDid): AdminCommand =>
  Match.valueTags(mutation, {
    Register: (): AdminCommand => new Register({ did }),
    PublishKey: ({ key }): AdminCommand => new PublishKey({ did, key }),
    RotateKey: ({ key }): AdminCommand => new RotateKey({ did, key }),
    PublishPds: ({ endpoint }): AdminCommand => new PublishPds({ did, endpoint }),
    Retire: (): AdminCommand => new Retire({ did }),
  });

const inWindow = (payload: Payload, now: number): boolean =>
  payload.issuedAt <= now + clockSkewMillis &&
  payload.expiresAt > now &&
  payload.issuedAt < payload.expiresAt &&
  payload.expiresAt - payload.issuedAt <= maxWindowMillis;

export const verifyAdmin = Effect.fn('verifyAdmin')(function* (options: {
  readonly body: string;
  readonly issuer: IssuerPin | undefined;
  readonly audience: string;
  readonly now: number;
}) {
  if (new TextEncoder().encode(options.body).length > maxBodyBytes) {
    return yield* new BodyTooLarge();
  }
  const issuer = options.issuer;
  if (issuer === undefined) return yield* unauthorized('no issuer pinned');
  const envelope = Schema.decodeUnknownOption(Signed, strict)(options.body);
  if (Option.isNone(envelope)) return yield* unauthorized('not a signed envelope');
  const { payload: text, signature: encoded } = envelope.value;

  const signature = fromBase64Url(encoded);
  if (signature.length !== 64 || !isLowS(signature)) {
    return yield* unauthorized('not a 64-byte low-S signature');
  }
  const valid = yield* Effect.promise(() =>
    crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      issuer.key,
      signature,
      adminBytes(text),
    ),
  );
  if (!valid) return yield* unauthorized('signature does not verify');

  const payload = Schema.decodeUnknownOption(PayloadJson, strict)(text);
  if (Option.isNone(payload)) return yield* new InvalidCommand();
  const { value } = payload;
  if (value.v !== 1) return yield* unauthorized('unknown version');
  if (value.audience !== options.audience) return yield* unauthorized('another audience');
  if (value.issuer !== issuer.did) return yield* unauthorized('another issuer');
  if (!inWindow(value, options.now)) return yield* unauthorized('outside its window');

  const did = Schema.decodeUnknownResult(AccountDid)(value.command.did);
  if (Result.isFailure(did)) return yield* new InvalidTarget();
  const commandId = yield* Effect.promise(() => commandIdFor(text));
  return { commandId, command: toCommand(value.command, did.success) } satisfies Verified;
});
