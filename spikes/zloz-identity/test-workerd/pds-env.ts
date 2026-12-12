/**
 * Throwaway Cirrus credentials for a local stack: a fresh secp256k1 signing key, admin token,
 * JWT secret and password hash per run. They exist only in the test process and the local
 * Worker it starts.
 */
import { randomBytes } from 'node:crypto';

import { Secp256k1Keypair } from '@atproto/crypto';

export type LocalPds = {
  readonly env: Readonly<Record<string, string>>;
  readonly authToken: string;
  /** The PDS's signing key as a multibase, as its DID document would publish it. */
  readonly signingKeyPublic: string;
};

export const localPds = async (port: number): Promise<LocalPds> => {
  const keypair = await Secp256k1Keypair.create({ exportable: true });
  const signingKeyPublic = keypair.did().slice('did:key:'.length);
  const authToken = randomBytes(32).toString('hex');
  return {
    authToken,
    signingKeyPublic,
    env: {
      ZID_PDS_PORT: String(port),
      ZID_PDS_SIGNING_KEY: Buffer.from(await keypair.export()).toString('hex'),
      ZID_PDS_SIGNING_KEY_PUBLIC: signingKeyPublic,
      ZID_PDS_AUTH_TOKEN: authToken,
      ZID_PDS_JWT_SECRET: randomBytes(32).toString('hex'),
      // Cirrus compares with bcryptjs, which reads Bun's `$2b$` hashes.
      ZID_PDS_PASSWORD_HASH: Bun.password.hashSync(randomBytes(16).toString('hex'), {
        algorithm: 'bcrypt',
        cost: 4,
      }),
    },
  };
};
