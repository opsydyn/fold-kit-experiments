import { chartCommandOf } from '@opsydyn/foldkit-viz/interaction/keyboard';
import { Effect } from 'effect';
import { Component, Mount } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { Message } from './core';
import type { MarkRef } from './marks';
import { attachInspect, CLEARED_EVENT, EmptyFact, POINTED_EVENT, PointedFact } from './pointer';

import * as styles from './inspect-chart.css';

/** The chart's own element, so the pointer's facts reach `update` as typed events. */
export const InspectChartElement = Html.customElement({
  tag: 'effect-inspect-chart',
  events: { [POINTED_EVENT]: PointedFact, [CLEARED_EVENT]: EmptyFact },
});

/** Listens for the pointer on the chart for as long as it is on the page. */
export const ForwardInspectPointer = Mount.make(
  'ForwardInspectChartPointer',
  { args: {} },
  (element: HTMLElement) => {
    const listen = Effect.sync(() => attachInspect(element));
    return Effect.acquireRelease(listen, (detach) => Effect.sync(detach)).pipe(
      Effect.map(() => Component.noop),
    );
  },
);

export const surface = (h: Html.H<Message>, name: string, indexOf: (ref: MarkRef) => number) =>
  InspectChartElement(h)
    .attrs({
      class: styles.chart,
      role: 'group',
      tabindex: '0',
      'data-effect-ui-arrows': '',
      'aria-roledescription': 'interactive chart',
      'aria-label': `${name}: arrow keys read its values`,
    })
    .on(
      'keydown',
      ({ key, ctrl, alt, meta, composing }) => {
        const command = composing
          ? undefined
          : chartCommandOf(key, { ctrlKey: ctrl, altKey: alt, metaKey: meta });
        return command === undefined ? undefined : Message.PressedChartKey({ command });
      },
      { preventDefault: true },
    )
    .on('blur', Message.ClearedMark())
    .onMount(ForwardInspectPointer({}))
    .on(POINTED_EVENT, (ref) => Message.PointedMark({ index: indexOf(ref) }))
    .on(CLEARED_EVENT, Message.ClearedMark());
