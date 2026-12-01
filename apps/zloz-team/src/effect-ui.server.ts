import { AtomRegistry } from 'effect/reactivity';

import { islands } from './islands';

/**
 * What every server render shares. The registry outlives a request, so nothing from a
 * request goes into an Atom here: a shared Atom renders its starting value for everyone,
 * and an island draws what its props say.
 */
export default islands.serverRuntime({ layer: AtomRegistry.layer });
