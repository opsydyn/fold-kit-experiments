/**
 * The identity Worker's program, shared by the local Worker and the spike stage's: serves
 * DID documents and handles, and applies commands signed by the pinned issuer. It holds
 * no private key.
 */
import * as DomainCloudflare from '@alchemy.run/domain/Cloudflare';
import { Clock, Config, Effect, Layer } from 'effect';
import { layerWebCrypto } from 'effect/crypto/SecureRandom';
import { HttpServerRequest, HttpServerResponse } from 'effect/http';

import { pinIssuer } from './admin';
import { audienceFor } from './admin-wire';
import { IdentityModel } from './model';
import { domainRegistry } from './registry';
import { routeIdentity } from './router';

export const zidOptions = {
  workersDev: false,
  compatibility: { date: '2026-11-11', flags: ['nodejs_compat'] },
};

export const zidProgram = Effect.gen(function* () {
  // The issuer's public key only, as a did:key. Without it every admin command is refused.
  const issuerDid = yield* Config.String('ZID_ISSUER').pipe(Config.withDefault(''));
  const audience = audienceFor(yield* Config.String('ZID_STAGE'));
  const registry = yield* domainRegistry.pipe(
    Effect.provide(
      IdentityModel.layer(Layer.empty).pipe(
        Layer.provide(DomainCloudflare.layerDurableObjects()),
        Layer.provide(layerWebCrypto),
      ),
    ),
  );
  return {
    fetch: Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;
      const web = yield* HttpServerRequest.toWeb(request).pipe(Effect.orDie);
      const now = yield* Clock.currentTimeMillis;
      const issuer = yield* Effect.promise(() => pinIssuer(issuerDid || undefined));
      const response = yield* routeIdentity({ request: web, registry, issuer, audience, now });
      // Names the Worker, so the CLI can tell it from the zone's wildcard record.
      response.headers.set('x-zid', '1');
      return HttpServerResponse.fromWeb(response);
    }),
  };
});
