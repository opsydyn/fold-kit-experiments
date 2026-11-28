import { writeFileSync } from 'node:fs';

import { Effect, Layer } from 'effect';

import { greetLayer } from './apps/greeter/main';
import { islands } from './islands';

// Leaves a file behind when the layer is built, which the compatibility check reads.
// oxlint-disable-next-line linteffect/no-blocking-call-in-effect -- One small file, written once in a build.
const built = Effect.sync(() => writeFileSync('server-runtime.txt', 'built'));

export default islands.serverRuntime({
  layer: Layer.merge(greetLayer, Layer.effectDiscard(built)),
  budget: '100 millis',
});
