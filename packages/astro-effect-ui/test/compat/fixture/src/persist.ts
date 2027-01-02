import { astroComponent } from '@opsydyn/astro-effect-ui/component';
import { Effect, Schema, Stream } from 'effect';
import { UiSchema, Subscription } from 'effect/ui';
import { Html } from 'effect/ui/html';

const Message = UiSchema.TaggedEnum({ ClickedAdd: {}, ChangedLabel: {} });
const acquired = Effect.sync(() => window.dispatchEvent(new Event('counter-acquired')));
const lifetime = Stream.unwrap(
  Effect.acquireRelease(acquired, () =>
    Effect.sync(() => window.dispatchEvent(new Event('counter-released'))),
  ).pipe(Effect.map(() => Stream.never)),
);

export default astroComponent(
  Html.component({
    name: 'PersistCounter',
    props: Schema.Struct({ label: Schema.String, reset: Schema.Boolean }),
    slots: ['default'],
    model: Schema.Int,
    message: Message,
  }).make({
    init: () => 0,
    subscriptions: () => [Subscription.make('counter', lifetime)],
    onPropsChange: (props) => (props.reset ? Message.ChangedLabel() : undefined),
    update: ({ model }, message) => (message._tag === 'ClickedAdd' ? model + 1 : 0),
    view: (h, count) =>
      h.div.children(
        h.button.on('click', Message.ClickedAdd()).children(h.props.label + ' ' + count),
        h.slots.default,
      ),
  }),
);
