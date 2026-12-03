// Shared helpers for the renderer-semantics probes. Effect UI 4.2.0, test host.
import { Effect } from 'effect';
import { TestHost } from 'effect/ui/testing';

export const run = <A>(body: Effect.Effect<A, unknown, any>): Promise<A> =>
  Effect.runPromise(
    (body as Effect.Effect<A, unknown, never>).pipe(
      Effect.scoped,
      Effect.provide(TestHost.layer()),
    ) as Effect.Effect<A>,
  );

export interface Ops {
  readonly total: number;
  readonly create: number;
  readonly insert: number;
  readonly remove: number;
  readonly attr: number;
  readonly prop: number;
  readonly text: number;
}

// The test host records every mutation the renderer asks of it as a string
// (TestHost.ts:293-337): create, text, attr, prop, insert, remove, head.
export const tally = (operations: ReadonlyArray<string>): Ops => {
  const out = {
    total: operations.length,
    create: 0,
    insert: 0,
    remove: 0,
    attr: 0,
    prop: 0,
    text: 0,
  };
  for (const op of operations) {
    if (op.startsWith('create ')) out.create += 1;
    else if (op.startsWith('insert ')) out.insert += 1;
    else if (op.startsWith('remove ')) out.remove += 1;
    else if (op.startsWith('attr ')) out.attr += 1;
    else if (op.startsWith('prop ')) out.prop += 1;
    else if (op.startsWith('text ')) out.text += 1;
  }
  return out;
};

export const fmt = (ops: Ops): string =>
  `ops=${ops.total} (create=${ops.create} insert=${ops.insert} remove=${ops.remove} attr=${ops.attr} prop=${ops.prop} text=${ops.text})`;

export const median = (values: ReadonlyArray<number>): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};
