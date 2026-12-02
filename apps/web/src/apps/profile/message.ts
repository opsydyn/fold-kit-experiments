import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';

export const Message = UiSchema.TaggedEnum({
  RestoredUsername: { username: Schema.String },
  UpdatedDraft: { value: Schema.String },
  ClickedSave: {},
  CompletedSaveUsername: { username: Schema.String },
});
export type Message = typeof Message.Type;
