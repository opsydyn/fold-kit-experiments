import { Data } from 'effect';

class SchemaValidationUnavailable extends Data.TaggedError('SchemaValidationUnavailable') {}

/**
 * One guard per Worker auth service (one database and plugin set). Never hold a
 * request's adapter, promise, identity or permissions across workerd executions.
 * Concurrent cold starts may each validate. A failed check never extends the window.
 */
export function createSchemaGuard() {
  let verifiedAt: number | undefined;
  return async (now: number, check: (() => Promise<void> | undefined) | undefined) => {
    if (!check) throw new SchemaValidationUnavailable();
    if (verifiedAt !== undefined && now >= verifiedAt && now - verifiedAt < 300_000) return;
    verifiedAt = undefined;
    await check();
    verifiedAt = now;
  };
}
