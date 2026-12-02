import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';

export const Message = UiSchema.TaggedEnum({
  Ticked: { dt: Schema.Number },
  HoveredBar: { index: Schema.Number },
  BlurredBar: {},
});
export type Message = typeof Message.Type;
