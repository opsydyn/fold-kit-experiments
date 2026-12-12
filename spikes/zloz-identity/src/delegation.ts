/**
 * The delegation record, `xyz.opsydyn.zloz.agent.delegation`: the operator says which agent
 * may act for which team, with which capabilities, until when.
 *
 * The repository's own signature proves only that the repository published the record, and
 * the repository's key lives with the PDS. Authority comes from `issuerSignature`: a detached
 * ES256 signature by the issuer key, made on the operator machine. Rat King signs its records
 * the same way, over domain-separated DAG-CBOR (`docs/edge.md`, joelhooks/rat-king@02065c35).
 *
 * The signed bytes are a domain prefix and the DAG-CBOR of `{ repo, rkey, record }`, where
 * `record` is the record without `issuerSignature`. Binding the repository and record key
 * means a signature copied to another repository or key never verifies.
 */
import { encode } from '@atcute/cbor';
import { Schema } from 'effect';

import { importP256Multikey, isLowS } from './multikey';

export const delegationCollection = 'xyz.opsydyn.zloz.agent.delegation';
export const delegationContext = 'opsydyn.zid.delegation.v1\0';
export const maxDelegationMillis = 7 * 24 * 60 * 60 * 1000;

/** ADR 0136's capabilities. The set is open: a verifier ignores what it does not know. */
export const knownCapabilities = ['read', 'presence'] as const;

const Text = Schema.String.check(Schema.isMaxLength(256));

/** What the issuer signs: every field of the record but the signature. */
export const DelegationClaim = Schema.Struct({
  $type: Schema.Literal(delegationCollection),
  agent: Text,
  team: Text,
  capabilities: Schema.Array(Schema.String.check(Schema.isMaxLength(64))).check(
    Schema.isMaxLength(16),
  ),
  /** RFC 3339, UTC, as atproto's `datetime` format requires. */
  notBefore: Text,
  expiresAt: Text,
});
export type DelegationClaim = typeof DelegationClaim.Type;

export const IssuerSignature = Schema.Struct({
  /** The DID URL of the key that signed: `<operator DID>#zid-issuer-<n>`. */
  key: Text,
  /** 64 bytes, `r ‖ s`, low-S. */
  signature: Schema.Uint8Array,
});

/** The record as a verifier reads it out of the repository. */
export const Delegation = Schema.Struct({
  ...DelegationClaim.fields,
  issuerSignature: IssuerSignature,
});
export type Delegation = typeof Delegation.Type;

/** The bytes the issuer signs for a record at `at://<repo>/<collection>/<rkey>`. */
export const delegationBytes = (
  repo: string,
  rkey: string,
  claim: DelegationClaim,
): Uint8Array<ArrayBuffer> => {
  const prefix = new TextEncoder().encode(delegationContext);
  // Field by field: nothing outside the claim is ever signed or checked.
  const body = encode({
    repo,
    rkey,
    record: {
      $type: claim.$type,
      agent: claim.agent,
      team: claim.team,
      capabilities: [...claim.capabilities],
      notBefore: claim.notBefore,
      expiresAt: claim.expiresAt,
    },
  });
  return Uint8Array.from([...prefix, ...body]);
};

/** Whether `signature` is the issuer's low-S signature over the claim at this location. */
export const verifyIssuerSignature = async (options: {
  readonly repo: string;
  readonly rkey: string;
  readonly claim: DelegationClaim;
  readonly signature: Uint8Array;
  readonly publicKeyMultibase: string;
}): Promise<boolean> => {
  if (!isLowS(options.signature)) return false;
  const key = await importP256Multikey(options.publicKeyMultibase);
  if (key === undefined) return false;
  return crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    Uint8Array.from(options.signature),
    delegationBytes(options.repo, options.rkey, options.claim),
  );
};
