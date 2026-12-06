/**
 * Verifies a delegation from its AT-URI alone, trusting neither Teams nor the PDS.
 *
 * In order, each refusing with the first failure:
 * 1. The URI names a delegation record in the expected operator's repository.
 * 2. The operator's DID document resolves, and names a PDS and a repository key.
 * 3. The PDS returns the record with a proof, and the proof's commit is signed by that key.
 * 4. The record decodes, and its issuer key is a `#zid-issuer-<n>` key in that document.
 * 5. The issuer's signature verifies over this repository, record key and claim.
 * 6. The window is at most 7 days, has started and has not ended.
 * 7. The issuer key was not rotated out before the window began.
 * 8. The agent's DID is one this registry serves, for the same team, resolves, and is active.
 *
 * A deleted record has no proof, so revocation is a refusal at step 3. The verifier reads
 * the repository's current state on every call and keeps nothing.
 */
import { verifyRecords } from '@atproto/repo';
import { Option, Result, Schema } from 'effect';

import {
  Delegation,
  delegationCollection,
  maxDelegationMillis,
  verifyIssuerSignature,
  type DelegationClaim,
} from './delegation';
import { didKeyPrefix, multikeyPattern } from './multikey';
import { parseHost, serviceDid } from './names';

export type Refusal =
  | 'NotADelegationUri'
  | 'WrongOperator'
  | 'OperatorUnresolved'
  | 'NoPds'
  | 'NoRepositoryKey'
  | 'RecordNotFound'
  | 'BadProof'
  | 'MalformedRecord'
  | 'WrongIssuerKey'
  | 'BadIssuerSignature'
  | 'WindowTooLong'
  | 'NotYetValid'
  | 'Expired'
  | 'IssuerKeyRotatedOut'
  | 'AgentNotServed'
  | 'TeamMismatch'
  | 'AgentUnresolved'
  | 'AgentRetired';

export type Verdict =
  | {
      readonly _tag: 'Valid';
      readonly uri: string;
      readonly claim: DelegationClaim;
      /** The DID URL of the issuer key that signed. */
      readonly issuerKey: string;
    }
  | { readonly _tag: 'Refused'; readonly reason: Refusal };

const refuse = (reason: Refusal): Verdict => ({ _tag: 'Refused', reason });

/** `fetch`, narrowed to what the verifier uses, so a caller can route hosts locally. */
export type Fetch = (url: string) => Promise<Response>;

const Document = Schema.Struct({
  id: Schema.String,
  alsoKnownAs: Schema.optionalKey(Schema.Array(Schema.String)),
  verificationMethod: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        id: Schema.String,
        publicKeyMultibase: Schema.optionalKey(Schema.String),
        rotatedOutAt: Schema.optionalKey(Schema.Int),
      }),
    ),
  ),
  service: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({ id: Schema.String, type: Schema.String, serviceEndpoint: Schema.String }),
    ),
  ),
});
type Document = typeof Document.Type;

const didWebPrefix = 'did:web:';

/** The document of a host-only `did:web`, or `undefined` if it does not resolve to itself. */
const resolve = async (did: string, fetcher: Fetch): Promise<Document | undefined> => {
  const host = did.slice(didWebPrefix.length);
  if (!did.startsWith(didWebPrefix) || !/^[a-z0-9.-]+$/.test(host)) return undefined;
  const response = await fetcher(`https://${host}/.well-known/did.json`).catch(() => undefined);
  if (response?.status !== 200) return undefined;
  const body: unknown = await response.json().catch(() => undefined);
  const document = Schema.decodeUnknownOption(Document)(body);
  return Option.isSome(document) && document.value.id === did ? document.value : undefined;
};

const uriPattern = /^at:\/\/(did:web:[a-z0-9.-]+)\/([a-zA-Z0-9.-]+)\/([2-7a-z]{13})$/;
const datetime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/;
const millis = (text: string): number | undefined =>
  datetime.test(text) && Number.isFinite(Date.parse(text)) ? Date.parse(text) : undefined;

/** The record at a location, proven against the repository key; `null` if it is absent. */
const provenRecord = async (options: {
  readonly pds: string;
  readonly repo: string;
  readonly rkey: string;
  readonly signingKey: string;
  readonly fetch: Fetch;
}): Promise<Result.Result<Delegation, Refusal>> => {
  const query = `did=${encodeURIComponent(options.repo)}&collection=${delegationCollection}&rkey=${options.rkey}`;
  const response = await options
    .fetch(`${options.pds}/xrpc/com.atproto.sync.getRecord?${query}`)
    .catch(() => undefined);
  if (response?.status !== 200) return Result.fail('RecordNotFound');
  const car = new Uint8Array(await response.arrayBuffer());
  const claims = await verifyRecords(car, options.repo, options.signingKey).catch(() => undefined);
  if (claims === undefined) return Result.fail('BadProof');
  const found = claims.find(
    (claim) => claim.collection === delegationCollection && claim.rkey === options.rkey,
  );
  if (found === undefined || found.record === null) return Result.fail('RecordNotFound');
  const record = Schema.decodeUnknownOption(Delegation, { onExcessProperty: 'error' })(
    found.record,
  );
  return Option.isSome(record) ? Result.succeed(record.value) : Result.fail('MalformedRecord');
};

/** Why the agent is not an active account of this registry for the team, if it is not. */
const agentRefusal = async (
  claim: DelegationClaim,
  fetcher: Fetch,
): Promise<Refusal | undefined> => {
  const host = claim.agent.startsWith(didWebPrefix) ? claim.agent.slice(didWebPrefix.length) : '';
  const parsed = parseHost(host);
  if (parsed?.kind !== 'agent') return 'AgentNotServed';
  if (parsed.team !== claim.team) return 'TeamMismatch';
  const document = await resolve(claim.agent, fetcher);
  if (document === undefined) return 'AgentUnresolved';
  // A retired account keeps its document, with no handle and every key rotated out.
  const active =
    document.alsoKnownAs?.includes(`at://${host}`) === true &&
    document.verificationMethod?.some(
      (method) => method.id === `${claim.agent}#atproto` && method.rotatedOutAt === undefined,
    ) === true;
  return active ? undefined : 'AgentRetired';
};

export const verifyDelegation = async (options: {
  readonly uri: string;
  /** Epoch milliseconds. */
  readonly now: number;
  readonly fetch: Fetch;
  /** The only repository whose delegations count. */
  readonly operator?: string;
}): Promise<Verdict> => {
  const operator = options.operator ?? serviceDid;
  const match = uriPattern.exec(options.uri);
  const [, repo, collection, rkey] = match ?? [];
  if (repo === undefined || rkey === undefined || collection !== delegationCollection) {
    return refuse('NotADelegationUri');
  }
  if (repo !== operator) return refuse('WrongOperator');

  const document = await resolve(repo, options.fetch);
  if (document === undefined) return refuse('OperatorUnresolved');
  const pds = document.service?.find(
    (service) => service.id === '#atproto_pds' && service.type === 'AtprotoPersonalDataServer',
  )?.serviceEndpoint;
  if (pds === undefined) return refuse('NoPds');
  const repositoryKey = document.verificationMethod?.find(
    (method) => method.id === `${repo}#atproto` && method.rotatedOutAt === undefined,
  )?.publicKeyMultibase;
  if (repositoryKey === undefined) return refuse('NoRepositoryKey');

  const record = await provenRecord({
    pds,
    repo,
    rkey,
    signingKey: `${didKeyPrefix}${repositoryKey}`,
    fetch: options.fetch,
  });
  if (Result.isFailure(record)) return refuse(record.failure);
  const { issuerSignature, ...claim } = record.success;

  // The exact key named by the record, and only an issuer key of this operator.
  const issuer = /^#zid-issuer-\d+$/.test(issuerSignature.key.slice(repo.length))
    ? document.verificationMethod?.find((method) => method.id === issuerSignature.key)
    : undefined;
  const issuerMultibase = issuer?.publicKeyMultibase;
  if (
    issuer === undefined ||
    issuerMultibase === undefined ||
    !issuerSignature.key.startsWith(`${repo}#`) ||
    !multikeyPattern.test(issuerMultibase)
  ) {
    return refuse('WrongIssuerKey');
  }
  const signed = await verifyIssuerSignature({
    repo,
    rkey,
    claim,
    signature: issuerSignature.signature,
    publicKeyMultibase: issuerMultibase,
  });
  if (!signed) return refuse('BadIssuerSignature');

  const notBefore = millis(claim.notBefore);
  const expiresAt = millis(claim.expiresAt);
  if (notBefore === undefined || expiresAt === undefined) return refuse('MalformedRecord');
  if (expiresAt <= notBefore || expiresAt - notBefore > maxDelegationMillis) {
    return refuse('WindowTooLong');
  }
  if (options.now < notBefore) return refuse('NotYetValid');
  if (options.now >= expiresAt) return refuse('Expired');
  if (issuer.rotatedOutAt !== undefined && issuer.rotatedOutAt <= notBefore) {
    return refuse('IssuerKeyRotatedOut');
  }

  const agent = await agentRefusal(claim, options.fetch);
  if (agent !== undefined) return refuse(agent);
  return { _tag: 'Valid', uri: options.uri, claim, issuerKey: issuerSignature.key };
};
