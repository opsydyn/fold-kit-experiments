import { astroComponent } from '@opsydyn/astro-effect-ui/component';
import { plotChart } from '@opsydyn/foldkit-viz/effect-ui/plot';
import { compilePlot, plotTable, type PlotSpec } from '@opsydyn/foldkit-viz/plot';

import { staticChart } from '../../apps/spec-app';
import { maxBars } from './limits';
import { inspectablesOf, readoutOf } from './marks';

/** Fixed gallery plots with a single inspectable bar series and optional guide rules. */
export function prepareBars(spec: PlotSpec) {
  const geometry = compilePlot(spec);
  const table = plotTable(spec);
  const marks = inspectablesOf(geometry);
  const first = geometry.facets[0]?.marks[0];
  if (
    spec.marks[0]?.mark !== 'bar' ||
    !marks.length ||
    marks.length > maxBars ||
    first?.graphics.length !== marks.length ||
    marks.some((m, i) => m.facet !== 0 || m.mark !== 0 || m.graphic !== i || m.spec !== 0)
  )
    throw new Error('Fixed bars need one complete, titled bar series first');
  return {
    Graphic: astroComponent(staticChart((h) => plotChart(h, geometry, { summary: true, table }))),
    props: { name: spec.title ?? 'Chart', readouts: marks.map((m) => readoutOf(spec, m)) },
  };
}
