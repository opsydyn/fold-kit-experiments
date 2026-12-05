import * as Cloudflare from '@alchemy.run/cloudflare';
import * as DomainCloudflare from '@alchemy.run/domain/Cloudflare';
import * as Alchemy from 'alchemy';
import { Layer } from 'effect';

import { localApp } from './tools/local-app';
import { requireLocalDevelopment } from './tools/local-only';

// Qualification is local only. Production has its own explicit activation gate.
requireLocalDevelopment();

export default Alchemy.Stack(
  'zloz-team-qualification',
  {
    providers: Layer.mergeAll(Cloudflare.providers(), DomainCloudflare.providers()),
    state: Alchemy.localState(),
  },
  localApp,
);
