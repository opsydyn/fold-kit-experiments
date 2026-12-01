import { Effect, Layer } from 'effect';
import { AtomRegistry } from 'effect/reactivity';

import { notRecorded } from './inspector-recording';
import { islands } from './islands';

// The inspector is for a developer's own machine: a development build, asked for by
// name, on a local address.
const inspected = () =>
  import.meta.env.PUBLIC_QUESTMANCER_DEVTOOLS === '1' &&
  ['localhost', '127.0.0.1'].includes(location.hostname);

const inspector = () =>
  Layer.unwrap(
    Effect.promise(() => import('@effect/ui-devtools')).pipe(
      Effect.map(({ DevTools }) => DevTools.layer({ webMcp: false, exclude: notRecorded })),
    ),
  );

/**
 * What every island on a page shares, built when the first one starts: the registry for
 * the Atoms islands share, and on a developer's machine the inspector.
 *
 * A production build takes the second branch at build time, so it carries none of the
 * inspector's code.
 */
export default islands.clientRuntime({
  layer: import.meta.env.DEV
    ? Layer.merge(AtomRegistry.layer, inspected() ? inspector() : Layer.empty)
    : AtomRegistry.layer,
});
