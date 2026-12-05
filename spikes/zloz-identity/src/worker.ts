/** The identity Worker for local workerd: no hostname of its own. */
import * as Cloudflare from '@alchemy.run/cloudflare';
import { Config } from 'effect';

import { zidOptions, zidProgram } from './worker-program';

export default class ZidWorker extends Cloudflare.Worker<ZidWorker>()(
  'ZlozIdentitySpike',
  {
    ...zidOptions,
    main: import.meta.url,
    dev: { port: Config.Number('ZID_PORT'), strictPort: true },
  },
  zidProgram,
) {}
