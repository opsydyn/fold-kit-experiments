// Run in separate processes so a compiler registration cannot leak between modes.
import assert from 'node:assert/strict';

import { Schema } from 'effect';
import { enable } from 'effect/schema/SchemaJITCompiler';

import { BrowserInput } from '../packages/foldkit-zloz/src/browser-input';

const mode = Schema.decodeUnknownSync(Schema.Literals(['default', 'jit']))(process.argv[2]);
const setup = { default: () => undefined, jit: () => enable(BrowserInput.ast) };
setup[mode]();
const decode = Schema.decodeUnknownSync(BrowserInput);
const events = Array.from({ length: 5000 }, (_, i) => [
  { type: 'FitViewAnimationFrame', id: 1, time: 2 * i, reducedMotion: false },
  { type: 'ViewportNudged', delta: { x: 2 * i + 1, y: 0 } },
]).flat();
assert.throws(() =>
  decode({ type: 'FitViewAnimationFrame', id: 1, time: 'invalid', reducedMotion: false }),
);
assert.deepEqual(
  events.map((event) => decode(event)),
  events,
);
const sample = () => {
  const start = performance.now();
  const decoded = events.map((event) => decode(event));
  const elapsed = performance.now() - start;
  assert.deepEqual(decoded[decoded.length - 1], events[events.length - 1]);
  return elapsed;
};
for (let i = 0; i < 10; i++) sample();
const samples = Array.from({ length: 31 }, sample).sort((a, b) => a - b);
console.log({ mode, events: events.length, medianMs: samples[15], p95Ms: samples[29] });
