import * as Cloudflare from '@alchemy.run/cloudflare';
import * as DomainCloudflare from '@alchemy.run/domain/Cloudflare';
import * as Alchemy from 'alchemy';
import * as Secrets from 'alchemy/Secrets';
import { Config, Effect, Layer } from 'effect';

import { pdsBucketName, pdsProps, pdsWorkerName } from '../src/pds';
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
    // A closed local port as the only relay: a local stack never asks a real relay to crawl.
    const blobs = yield* Cloudflare.R2.Bucket(pdsBucketName);
    const pds = yield* Cloudflare.Worker(pdsWorkerName, {
      ...pdsProps('http://127.0.0.1:9', blobs),
      dev: { port: Config.Number('ZID_PDS_PORT'), strictPort: true },
    });
    return { url: worker.url, pdsUrl: pds.url };
  }),
);
