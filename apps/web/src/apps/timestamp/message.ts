import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';

export const Message = UiSchema.TaggedEnum({
  FormattedStart: { label: Schema.String },
  Ticked: { deltaTimeMs: Schema.Number },
});
export type Message = typeof Message.Type;
