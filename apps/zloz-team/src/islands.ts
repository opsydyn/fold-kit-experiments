import { defineIslands } from '@opsydyn/astro-effect-ui/runtime';
import type { AtomRegistry } from 'effect/reactivity';

/**
 * What an island on a Teams page may rely on: the registry that holds the Atoms two
 * islands share. Both runtime modules provide it, and an island that reads one is
 * wrapped with this `astroComponent`.
 */
export const islands = defineIslands<AtomRegistry.AtomRegistry>();
