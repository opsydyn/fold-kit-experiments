import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';

export const Message = UiSchema.TaggedEnum({
  ReceivedUsername: { username: Schema.String },
});
export type Message = typeof Message.Type;
