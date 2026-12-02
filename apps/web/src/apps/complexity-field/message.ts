import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';

export const Message = UiSchema.TaggedEnum({
  InspectedModule: { key: Schema.NullOr(Schema.String) },
  SelectedModule: { key: Schema.String },
});
export type Message = typeof Message.Type;
