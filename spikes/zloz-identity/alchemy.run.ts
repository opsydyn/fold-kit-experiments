/**
 * The spike stage: the identity Worker at `zid.opsydyn.xyz`. Declared and typechecked only;
 * deploying it needs the owner's go-ahead (docs/spikes/zloz-atproto-identity.md).
 *
 * - Stage `spike` only, with `ZID_STAGE` equal to it: the admin audience names the stage.
 * - `ZID_ISSUER` is the issuer's public key as a `did:key`. No private key is configured.
 * - The Worker is protected: Alchemy refuses any plan that would delete or replace it,
 *   because deleting it detaches every agent hostname, and a freed hostname can be reissued.
 */
import * as Cloudflare from '@alchemy.run/cloudflare';
import * as DomainCloudflare from '@alchemy.run/domain/Cloudflare';
import * as Alchemy from 'alchemy';
import { Config, Data, Effect, Layer, Schema } from 'effect';

import { multikeyPattern } from './src/multikey';
import SpikeZidWorker from './src/worker-spike';

class SpikeStageOnly extends Data.TaggedError('SpikeStageOnly')<{ readonly stage: string }> {}

const IssuerPin = Schema.String.check(
  Schema.isPattern(new RegExp(`^did:key:${multikeyPattern.source.slice(1, -1)}$`)),
);

export default Alchemy.Stack(
  'zloz-identity-spike',
  {
    providers: Layer.mergeAll(Cloudflare.providers(), DomainCloudflare.providers()),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const stage = yield* Alchemy.Stage;
    const configured = yield* Config.String('ZID_STAGE');
    // A stack's error channel is ConfigError: refusing another stage is a defect, before any plan.
    if (stage !== 'spike' || configured !== stage)
      return yield* Effect.die(new SpikeStageOnly({ stage }));
    yield* Config.schema(IssuerPin, 'ZID_ISSUER');
    const worker = yield* SpikeZidWorker.pipe(Alchemy.RemovalPolicy.protect());
    return { url: worker.url };
  }),
);
