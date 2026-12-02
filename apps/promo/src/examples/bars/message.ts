import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';

import { Mode, Orientation, Paint } from './model';
export const Message = UiSchema.TaggedEnum({
  SelectedMode: { mode: Mode },
  SelectedOrientation: { orientation: Orientation },
  SelectedPaint: { paint: Paint },
  RecordedWidth: { width: Schema.Number },
  InspectedBar: { key: Schema.String },
  ClickedReset: {},
});
export type Message = typeof Message.Type;
