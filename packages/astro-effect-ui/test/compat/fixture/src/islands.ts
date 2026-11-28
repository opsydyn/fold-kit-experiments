import { defineIslands } from '@opsydyn/astro-effect-ui/runtime';

import type { Greet } from './apps/greeter/main';

/** The services this site's islands may use. Both runtime modules must provide them. */
export const islands = defineIslands<Greet>();
