import * as Domain from '@alchemy.run/domain';
import { Effect, Layer, Result } from 'effect';

import { IdentityModel } from '../src/model';
import { encodeP256Multikey } from '../src/multikey';
import { agentDid, type AccountDid } from '../src/names';

export const inMemory = () => IdentityModel.layer(Layer.empty).pipe(Layer.provide(Domain.InMemory));

export const did = (agent: string, team = 'core'): AccountDid => {
  const result = agentDid(agent, team);
  if (Result.isFailure(result)) throw new Error(result.failure.reason);
  return result.success;
};

export const newKeyPair = async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ]);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const multibase = encodeP256Multikey(raw);
  if (Result.isFailure(multibase)) throw new Error(multibase.failure.reason);
  return { pair, multibase: multibase.success };
};

export const atprotoKey = (publicKeyMultibase: string) =>
  ({ purpose: 'atproto', publicKeyMultibase }) as const;
