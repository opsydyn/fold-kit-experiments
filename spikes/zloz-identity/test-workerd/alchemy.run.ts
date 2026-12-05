import * as Cloudflare from '@alchemy.run/cloudflare';
import * as DomainCloudflare from '@alchemy.run/domain/Cloudflare';
import * as Alchemy from 'alchemy';
import * as Secrets from 'alchemy/Secrets';
import { Effect, Layer } from 'effect';

import ZidWorker from '../src/worker';
import { requireLocalDevelopment } from '../tools/local-only';

requireLocalDevelopment();

export default Alchemy.Stack(
  'zloz-identity-spike-test',
  {
    providers: Layer.mergeAll(Cloudflare.providers(), DomainCloudflare.providers()),
    state: Alchemy.localState(),
    secrets: Secrets.ProcessEnv(),
  },
  Effect.gen(function* () {
    const worker = yield* ZidWorker;
    return { url: worker.url };
  }),
);
