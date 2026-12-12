/**
 * The registry the routes use, over the identity model's clients. A command answers once
 * the View has applied it, so a read after a 200 sees the change. (`DefaultConsistency`
 * would do this too, but a client reads it when its Layer is built, not when it is used.)
 */
import { Effect, Result } from 'effect';

import type { Verified } from './admin';
import { Account, IdentityRecord } from './model';
import type { Applied, Registry } from './router';

export const domainRegistry = Effect.gen(function* () {
  const accounts = yield* Account;
  const records = yield* IdentityRecord;
  const apply = Effect.fn('apply')(function* ({ commandId, command }: Verified) {
    const sent = yield* Effect.result(accounts.send(command, { commandId }));
    if (Result.isFailure(sent)) {
      return { _tag: 'Refused', rejection: sent.failure._tag } satisfies Applied;
    }
    const read = yield* Effect.result(
      records.snapshot(Account.ref(command.did), { atLeast: sent.success }),
    );
    // Committed, but not yet readable: resending the same body is safe.
    if (Result.isFailure(read)) return { _tag: 'Pending' } satisfies Applied;
    return {
      _tag: 'Committed',
      stream: sent.success.stream,
      version: sent.success.version,
    } satisfies Applied;
  });
  const record = Effect.fn('record')(function* (did: Parameters<Registry['record']>[0]) {
    const snapshot = yield* records.snapshot(Account.ref(did));
    return snapshot.state;
  });
  const registry: Registry = { record, apply };
  return registry;
});
