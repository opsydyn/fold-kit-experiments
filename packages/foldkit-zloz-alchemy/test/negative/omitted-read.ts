// Minimal pinned upstream compatibility probe. It failed under
// exactOptionalPropertyTypes: true on beta.85 and compiles on beta.88, which
// removed aggregate `read`; it now guards against that regression returning.
import * as Domain from '@alchemy.run/domain';
import { Schema } from 'effect';
class Changed extends Domain.Event('Changed', {}) {}
class Change extends Domain.Command('Change', {
  input: { id: Schema.String },
  events: [Changed],
}) {}
class Item extends Domain.Aggregate('Item', {
  id: Schema.String,
  state: Schema.Number,
  initial: 0,
  commands: [Change],
  keyOf: (command) => command.id,
  decide: { Change: () => [] },
  evolve: { Changed: (state) => state },
}) {}
export const probe: Domain.Model.Any = Domain.Model('Probe', { aggregates: [Item] });
