import { astroComponent } from '@opsydyn/astro-effect-ui/component';
import { Schema } from 'effect';
import { Html } from 'effect/ui/html';

import { Message, Model, init, update } from './core';
import { surface } from './surface';

import * as styles from './inspect-chart.css';

export default astroComponent(
  Html.component({
    name: 'FixedBarInspector',
    props: Schema.Struct({ name: Schema.String, readouts: Schema.Array(Schema.String) }),
    slots: ['default'],
    model: Model,
    message: Message,
  }).make({
    init: () => init,
    update: ($, message) => update($.model, message, $.props.readouts.length),
    view: (h, { active }) =>
      surface(h, h.props.name, (ref) => (ref.facet === 0 && ref.mark === 0 ? ref.graphic : -1))
        .attr('data-active-bar', active === null ? '' : String(active))
        .children(
          h.slots.default,
          h.p
            .class(styles.readout)
            .attrs({ 'aria-live': 'polite' })
            .children(active === null ? '' : (h.props.readouts[active] ?? '')),
        ),
  }),
);
