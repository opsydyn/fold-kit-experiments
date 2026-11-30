import { defineIslands } from '@opsydyn/astro-effect-ui/runtime';
import { Effect, Layer } from 'effect';

import { notRecorded } from './inspector-recording';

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
 * What every island on a page shares, built when the first one starts.
 *
 * A production build takes the second branch at build time, so it has no runtime to
 * build and none of the inspector's code.
 */
export default defineIslands().clientRuntime(
  import.meta.env.DEV ? { layer: inspected() ? inspector() : Layer.empty } : {},
);
