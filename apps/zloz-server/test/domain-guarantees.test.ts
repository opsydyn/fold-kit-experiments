import { expect, test } from 'bun:test';

import * as Domain from '@alchemy.run/domain';
import { Effect, Layer, Schema } from 'effect';

/**
 * The Domain engine guarantees the Zloz server relies on, checked through public
 * clients only. They replace beta.85's storage-trace tests, which pinned one
 * Durable Object per View: these hold whatever the engine stores underneath.
 */
class Added extends Domain.Event('GuaranteeAdded', { amount: Schema.Number }) {}
class Add extends Domain.Command('GuaranteeAdd', {
  input: { id: Schema.String, amount: Schema.Number },
  events: [Added],
}) {}
class Counter extends Domain.Aggregate('GuaranteeCounter', {
  id: Schema.String,
  state: Schema.Number,
  initial: 0,
  commands: [Add],
  keyOf: (command) => command.id,
  decide: { GuaranteeAdd: (_state, command) => [new Added({ amount: command.amount })] },
  evolve: { GuaranteeAdded: (state, event) => state + event.amount },
}) {}
class Total extends Domain.Event('GuaranteeTotal', { total: Schema.Number }) {}
/** Its state refuses a total above 10, as Zloz frames refuse records past their bounds. */
class Bounded extends Domain.View('GuaranteeBounded', {
  from: [Counter],
  key: Counter,
  state: Schema.Struct({ total: Schema.Number.pipe(Schema.check(Schema.isLessThanOrEqualTo(10))) }),
  initial: { total: 0 },
  events: [Total],
  evolve: { GuaranteeAdded: (state, event) => ({ total: state.total + event.amount }) },
  emit: { GuaranteeAdded: (_event, context) => new Total({ total: context.after?.total ?? 0 }) },
}) {}
class Model extends Domain.Model('GuaranteeModel', { aggregates: [Counter], views: [Bounded] }) {}

const layer = () => Model.layer(Layer.empty).pipe(Layer.provide(Domain.InMemory));

test('a View delivery that fails its state schema commits nothing and stops that View', async () => {
  await Effect.runPromise(
    Effect.gen(function* () {
      const counters = yield* Counter;
      const view = yield* Bounded;
      const good = yield* counters.send(new Add({ id: 'a', amount: 4 }));
      yield* view.snapshot(Counter.ref('a'), { atLeast: good });
      const bad = yield* counters.send(new Add({ id: 'a', amount: 50 }));
      const waited = yield* Effect.result(
        view.snapshot(Counter.ref('a'), { atLeast: bad }).pipe(Effect.timeout('500 millis')),
      );
      expect(waited._tag).toBe('Failure');
      // No partial state and no emitted entry for the failing delivery.
      expect((yield* view.snapshot(Counter.ref('a'))).state).toEqual({ total: 4 });
      expect((yield* view.list(Counter.ref('a'))).entries.map((entry) => entry.event)).toEqual([
        new Total({ total: 4 }),
      ]);
      // The aggregate keeps committing; that key's View stays where it stopped.
      yield* counters.send(new Add({ id: 'a', amount: 1 }));
      expect(yield* counters.get('a')).toBe(55);
      expect((yield* view.snapshot(Counter.ref('a'))).state).toEqual({ total: 4 });
      // On Domain.InMemory the stall also holds the View's other keys (beta.88); a
      // decide that refuses out-of-bounds state first is what keeps it from happening.
    }).pipe(Effect.provide(layer()), Effect.scoped),
  );
}, 30_000);

test('a command id commits once; resent with another input it is refused', async () => {
  await Effect.runPromise(
    Effect.gen(function* () {
      const counters = yield* Counter;
      const view = yield* Bounded;
      const first = yield* counters.send(new Add({ id: 'a', amount: 2 }), { commandId: 'once' });
      const again = yield* counters.send(new Add({ id: 'a', amount: 2 }), { commandId: 'once' });
      expect(again).toEqual(first);
      const reused = yield* Effect.result(
        counters.send(new Add({ id: 'a', amount: 3 }), { commandId: 'once' }),
      );
      expect(reused).toMatchObject({ _tag: 'Failure', failure: { _tag: 'CommandIdReused' } });
      expect(yield* counters.get('a')).toBe(2);
      yield* view.snapshot(Counter.ref('a'), { atLeast: first });
      expect((yield* view.list(Counter.ref('a'))).entries).toHaveLength(1);
    }).pipe(Effect.provide(layer()), Effect.scoped),
  );
}, 30_000);
