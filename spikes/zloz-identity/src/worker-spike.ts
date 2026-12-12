/**
 * The identity Worker on the spike stage: `zid.opsydyn.xyz` and every agent host, as
 * Custom Domains on `opsydyn.xyz`. Declared only: deploying it needs the owner's go-ahead.
 */
import * as Cloudflare from '@alchemy.run/cloudflare';

import { agentHosts } from './hosts';
import { serviceHost, zone } from './names';
import { zidOptions, zidProgram } from './worker-program';

export default class SpikeZidWorker extends Cloudflare.Worker<SpikeZidWorker>()(
  'ZlozIdentitySpike',
  {
    ...zidOptions,
    main: import.meta.url,
    domain: { name: serviceHost, zoneName: zone, aliases: [...agentHosts] },
  },
  zidProgram,
) {}
