import { plotChart } from '@opsydyn/foldkit-viz/effect-ui/plot';
import { chartCommandOf } from '@opsydyn/foldkit-viz/interaction/keyboard';
import { compilePlot, plotTable } from '@opsydyn/foldkit-viz/plot';
import type { PlotSpec } from '@opsydyn/foldkit-viz/plot';
import { Effect } from 'effect';
import { Component, Mount } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { init, Message, Model, update } from './core';
import { emphasise, inspectablesOf, readoutOf, refKey } from './marks';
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

/**
 * A chart from a plot spec whose titled marks can be inspected: hover or tap a
 * mark, or focus the chart and use the arrow keys, and it stands out and its
 * value is read out beneath the chart. The spec is compiled once, when the
 * module loads; a message only changes which mark is active.
 *
 * Rendered on the server it is the plain chart with an empty read-out, so a
 * page can leave it static until a reader reaches for it.
 */
export const inspectChart = (spec: PlotSpec) => {
  const geometry = compilePlot(spec);
  const table = plotTable(spec);
  const marks = inspectablesOf(geometry);
  const indexOf = new Map(marks.map((mark, index) => [refKey(mark), index]));
  const readouts = marks.map((mark) => readoutOf(spec, mark));
  const name = spec.title ?? 'Chart';
  return Html.component({
    name: 'InspectableVizChart',
    model: Model,
    message: Message,
  }).make({
    init: () => init,
    update: ($, message) => update($.model, message, marks.length),
    view: (h, model) => {
      const active = model.active === null ? undefined : marks[model.active];
      const drawn = active === undefined ? geometry : emphasise(geometry, active);
      const options =
        active?.ring === undefined
          ? { summary: true, table }
          : { summary: true, table, overlay: { ring: active.ring } };
      return InspectChartElement(h)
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
        .on(POINTED_EVENT, (ref) => Message.PointedMark({ index: indexOf.get(refKey(ref)) ?? -1 }))
        .on(CLEARED_EVENT, Message.ClearedMark())
        .children(
          plotChart(h, drawn, options),
          h.p
            .class(styles.readout)
            .attrs({ 'aria-live': 'polite' })
            .children(model.active === null ? '' : (readouts[model.active] ?? '')),
        );
    },
  });
};
