/**
 * DID documents and handle answers, from an `IdentityRecord`. Pure.
 *
 * The shape follows Rat King's `apps/ratking-sh/src/identity/views.ts`
 * (joelhooks/rat-king@02065c35, MIT), with one change: `@context` holds URL strings only.
 * `@atproto/identity` 0.5.29 validates `@context` as `string | Array<url string>`, so an
 * inline term definition, as Rat King writes one, fails its validation.
 */
import type { AccountState } from './model';
import type { AccountDid } from './names';

/** Where the `rotatedOutAt` term is defined. */
export const contextUrl = 'https://zid.opsydyn.xyz/ns/v1';

/** The JSON-LD context served at {@link contextUrl}. */
export const zidContext = {
  '@context': {
    rotatedOutAt: {
      '@id': `${contextUrl}#rotatedOutAt`,
      '@type': 'http://www.w3.org/2001/XMLSchema#integer',
    },
  },
};

export const didContext = [
  'https://www.w3.org/ns/did/v1',
  'https://w3id.org/security/multikey/v1',
  // Names `rotatedOutAt`; the Worker serves it. JSON-LD processors fetch it, atproto's do not.
  contextUrl,
] as const;

export type VerificationMethod = {
  readonly id: string;
  readonly type: 'Multikey';
  readonly controller: string;
  readonly publicKeyMultibase: string;
  readonly rotatedOutAt?: number;
};

export type Service = {
  readonly id: '#atproto_pds';
  readonly type: 'AtprotoPersonalDataServer';
  readonly serviceEndpoint: string;
};

export type DidDocument = {
  readonly '@context': ReadonlyArray<string>;
  readonly id: string;
  readonly alsoKnownAs: ReadonlyArray<string>;
  readonly verificationMethod: ReadonlyArray<VerificationMethod>;
  /** Present only while an active account has a PDS. */
  readonly service?: ReadonlyArray<Service>;
};

/**
 * The document for a DID, or `null` if it was never registered. Each key is listed as
 * `#atproto-<version>`, oldest first, so signatures made before a rotation still verify;
 * the current key is listed first again as `#atproto`, which atproto resolvers read. The
 * issuer's keys are listed the same way, as `#zid-issuer-<version>`, with no moving alias: a
 * delegation names the exact key that signed it. A retired DID keeps its document, with
 * every key rotated out, no handle and no PDS.
 */
export const documentFor = (did: AccountDid, record: AccountState): DidDocument | null => {
  if (record.status === 'unregistered') return null;
  const method = (fragment: string, key: AccountState['keys'][number]): VerificationMethod => {
    const listed: VerificationMethod = {
      id: `${did}#${fragment}`,
      type: 'Multikey',
      controller: did,
      publicKeyMultibase: key.publicKeyMultibase,
    };
    return key.rotatedOutAt === null ? listed : { ...listed, rotatedOutAt: key.rotatedOutAt };
  };
  const current = record.keys.find((key) => key.purpose === 'atproto' && key.rotatedOutAt === null);
  const document: DidDocument = {
    '@context': didContext,
    id: did,
    alsoKnownAs:
      record.status === 'active' && record.handle !== null ? [`at://${record.handle}`] : [],
    verificationMethod: [
      ...(current === undefined ? [] : [method('atproto', current)]),
      ...record.keys.map((key) => method(`${key.purpose}-${key.version}`, key)),
    ],
  };
  return record.status === 'active' && record.pds !== undefined
    ? {
        ...document,
        service: [
          { id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: record.pds },
        ],
      }
    : document;
};

/** The DID a handle names: only an active account whose handle is this hostname. */
export const handleDid = (host: string, did: AccountDid, record: AccountState): AccountDid | null =>
  record.status === 'active' && record.handle === host ? did : null;
