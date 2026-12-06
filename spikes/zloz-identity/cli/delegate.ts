/**
 * Building and publishing delegation records on the operator machine. The issuer key signs
 * here; the PDS only stores the result and signs its own commit over it.
 */
import { now as tidNow } from '@atcute/tid';

import {
  delegationBytes,
  delegationCollection,
  maxDelegationMillis,
  type DelegationClaim,
} from '../src/delegation';
import { signLowS } from '../src/multikey';

/** A record as XRPC carries it: bytes as `{ $bytes: <base64> }`. */
export type DelegationJson = DelegationClaim & {
  readonly issuerSignature: {
    readonly key: string;
    readonly signature: { readonly $bytes: string };
  };
};

/** Whole seconds, UTC: the form atproto's `datetime` asks for. */
const datetime = (millis: number): string => `${new Date(millis).toISOString().slice(0, 19)}Z`;

export const claimFor = (options: {
  readonly agent: string;
  readonly team: string;
  readonly capabilities: ReadonlyArray<string>;
  readonly now: number;
  readonly ttlMillis: number;
}): DelegationClaim => ({
  $type: delegationCollection,
  agent: options.agent,
  team: options.team,
  capabilities: [...options.capabilities],
  notBefore: datetime(options.now),
  expiresAt: datetime(options.now + Math.min(options.ttlMillis, maxDelegationMillis)),
});

export const newRecordKey = (): string => tidNow();

/** Signs a claim for one repository and record key, with the issuer's private key. */
export const signDelegation = async (options: {
  readonly privateKey: CryptoKey;
  /** `<operator DID>#zid-issuer-<n>`. */
  readonly issuerKey: string;
  readonly repo: string;
  readonly rkey: string;
  readonly claim: DelegationClaim;
}): Promise<DelegationJson> => {
  const signature = await signLowS(
    options.privateKey,
    delegationBytes(options.repo, options.rkey, options.claim),
  );
  return {
    ...options.claim,
    issuerSignature: {
      key: options.issuerKey,
      // Unpadded, as atproto's JSON encoding of bytes is.
      signature: { $bytes: Buffer.from(signature).toString('base64').replace(/=+$/, '') },
    },
  };
};
