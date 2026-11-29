import { defineIslands as standalone } from '@opsydyn/astro-effect-ui/runtime';

export type {
  AnyClientRuntime,
  AnyServerRuntime,
  ClientRuntime,
  IslandFailure,
  IslandFallback,
  ServerRuntime,
} from '@opsydyn/astro-effect-ui/runtime';

export const defineIslands: typeof standalone = standalone;
