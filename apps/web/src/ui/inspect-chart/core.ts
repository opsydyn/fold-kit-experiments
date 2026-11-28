import { UiSchema } from '@effect/ui';
import { targetAfter } from '@opsydyn/foldkit-viz/interaction/keyboard';
import { Schema } from 'effect';

/**
 * A chart a reader can inspect, mark by mark: pointing at a titled mark, or
 * stepping to it with the keyboard, makes it the active one. The Model is that
 * one index, so the state an Astro island hydrates with stays a few bytes.
 */

/** The active mark's position among the chart's inspectable marks, or null at rest. */
export const Model = Schema.Struct({ active: Schema.NullOr(Schema.Int) });
export type Model = typeof Model.Type;

export const init: Model = { active: null };

/** A chart key's command, as foldkit-viz's keyboard contract gives it. */
const ChartCommand = Schema.TaggedUnion({
  Step: { by: Schema.Number },
  Jump: { to: Schema.Literals(['first', 'last']) },
  Clear: {},
  Select: {},
});

export const Message = UiSchema.TaggedEnum({
  /** The pointer came to rest on a mark, or a click or tap landed on it. */
  PointedMark: { index: Schema.Int },
  /** The pointer left every mark, or keyboard focus left the chart. */
  ClearedMark: {},
  /** A chart key: step, page, jump to an end or clear. */
  PressedChartKey: { command: ChartCommand },
});
export type Message = typeof Message.Type;

/** `count` is how many marks the chart has to inspect. */
export const update = (model: Model, message: Message, count: number): Model =>
  Message.match(message, {
    PointedMark: ({ index }) => (index >= 0 && index < count ? { active: index } : init),
    ClearedMark: () => init,
    PressedChartKey: ({ command }) => ({
      active: targetAfter(count, model.active ?? undefined, command) ?? null,
    }),
  });
