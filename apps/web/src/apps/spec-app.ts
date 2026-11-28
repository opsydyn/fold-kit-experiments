import type { View } from '@effect/ui';
import { Html } from '@effect/ui/html';
import type { PlotSpec } from '@opsydyn/foldkit-viz/plot';
import { Schema } from 'effect';

import { inspectChart } from '../ui/inspect-chart/component';

export const staticChart = (view: (h: Html.H<never>) => View.Content<never>) =>
  Html.component({
    name: 'StaticVizChart',
    model: Schema.Null,
    message: Schema.Never,
  }).make({
    init: () => null,
    update: ($) => $.model,
    view,
  });

/** A gallery chart from a spec: static until it is hydrated, then its marks can be inspected. */
export const specApp = (spec: PlotSpec) => inspectChart(spec);
