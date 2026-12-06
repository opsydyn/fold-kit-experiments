/**
 * The operator's repository: one Cirrus account for `did:web:zid.opsydyn.xyz`, whose DID
 * document the identity Worker serves. Cirrus signs commits with its own secp256k1 key, so
 * that key and the account's credentials are Worker secrets. They prove only that the
 * repository published a record: a delegation's authority is the issuer's signature, made on
 * the operator machine.
 */
import { fileURLToPath } from 'node:url';

import * as Cloudflare from '@alchemy.run/cloudflare';
import { Config } from 'effect';

import { serviceDid, serviceHost, zone } from './names';

/** The PDS's hostname: one label, so the zone's Universal SSL covers it. */
export const pdsHost = `zid-pds.${zone}`;
export const pdsWorkerName = 'ZlozIdentityPds';
export const pdsBucketName = 'ZidPdsBlobs';

/**
 * The PDS Worker's properties, without its placement: a stack adds `dev` locally or
 * `domain` on the spike stage. `relays` is where `requestCrawl` goes; a local stack passes a
 * closed port, never a real relay.
 */
export const pdsProps = <Blobs>(relays: string, blobs: Blobs) => ({
  main: fileURLToPath(new URL('./pds-worker.ts', import.meta.url)),
  workersDev: false,
  compatibility: { date: '2026-11-11', flags: ['nodejs_compat'] },
  env: {
    ACCOUNT: Cloudflare.DurableObject('AccountDurableObject', { storage: 'sqlite' }),
    BLOBS: blobs,
    DID: serviceDid,
    HANDLE: serviceHost,
    PDS_HOSTNAME: pdsHost,
    RELAYS: relays,
    SIGNING_KEY_PUBLIC: Config.String('ZID_PDS_SIGNING_KEY_PUBLIC'),
    SIGNING_KEY: Config.Redacted('ZID_PDS_SIGNING_KEY'),
    AUTH_TOKEN: Config.Redacted('ZID_PDS_AUTH_TOKEN'),
    JWT_SECRET: Config.Redacted('ZID_PDS_JWT_SECRET'),
    PASSWORD_HASH: Config.Redacted('ZID_PDS_PASSWORD_HASH'),
  },
});
