import { plotChart } from '@opsydyn/foldkit-viz/effect-ui/plot';
import { compilePlot, plotTable } from '@opsydyn/foldkit-viz/plot';
import type { PlotSpec } from '@opsydyn/foldkit-viz/plot';
import { Html } from 'effect/ui/html';

import { init, Message, Model, update } from './core';
import { emphasise, inspectablesOf, readoutOf, refKey } from './marks';
import { surface } from './surface';

import * as styles from './inspect-chart.css';
export { ForwardInspectPointer, InspectChartElement } from './surface';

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
      return surface(h, name, (ref) => indexOf.get(refKey(ref)) ?? -1).children(
        plotChart(h, drawn, options),
        h.p
          .class(styles.readout)
          .attrs({ 'aria-live': 'polite' })
          .children(model.active === null ? '' : (readouts[model.active] ?? '')),
      );
    },
  });
};
