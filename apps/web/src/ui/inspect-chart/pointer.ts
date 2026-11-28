import { Schema } from 'effect';

import type { MarkRef } from './marks';

/** The graphic under the pointer, by where it is drawn. */
export const PointedFact = Schema.Struct({
  facet: Schema.Int,
  mark: Schema.Int,
  graphic: Schema.Int,
});
export const EmptyFact = Schema.Struct({});

export const POINTED_EVENT = 'inspect-chart-pointed';
export const CLEARED_EVENT = 'inspect-chart-cleared';

const positionIn = (parents: ArrayLike<Element>, child: Element): number =>
  Array.prototype.indexOf.call(parents, child);

/**
 * The graphic an element belongs to, read from the chart's SVG: each mark is a
 * `.plot-mark` group whose children are its graphics in order, inside a
 * `.plot-facet` group. Undefined off every mark (an axis, the legend, the gap
 * between bars).
 */
export function refAt(chart: Element, target: EventTarget | null): MarkRef | undefined {
  const view = chart.ownerDocument.defaultView;
  if (view === null || !(target instanceof view.Element)) return undefined;
  const markGroup = target.closest('.plot-mark');
  const facetGroup = markGroup?.closest('.plot-facet');
  if (markGroup == null || facetGroup == null || !chart.contains(markGroup)) return undefined;
  // The graphic is the mark group's child that holds the target (itself, for most shapes).
  let drawn: Element = target;
  while (drawn.parentElement !== null && drawn.parentElement !== markGroup) {
    drawn = drawn.parentElement;
  }
  const facet = positionIn(chart.querySelectorAll('.plot-facet'), facetGroup);
  const mark = positionIn(facetGroup.querySelectorAll('.plot-mark'), markGroup);
  const graphic = positionIn(markGroup.children, drawn);
  return facet < 0 || mark < 0 || graphic < 0 ? undefined : { facet, mark, graphic };
}

/**
 * Forwards the pointer to the chart as facts about graphics: one event when it
 * comes to rest on a different graphic, one when it leaves them all. A click
 * counts as pointing, so a tap inspects on a touch screen. One listener set
 * serves the whole chart, however many marks it draws.
 *
 * A chart hydrated because the pointer entered it is already being pointed
 * at: the graphic under the pointer is reported once, on the next frame.
 */
export function attachInspect(chart: Element): () => void {
  let last: string | undefined;
  const report = (ref: MarkRef | undefined) => {
    const next = ref === undefined ? undefined : `${ref.facet}|${ref.mark}|${ref.graphic}`;
    if (next === last) return;
    last = next;
    chart.dispatchEvent(
      ref === undefined
        ? new CustomEvent(CLEARED_EVENT, { detail: {} })
        : new CustomEvent(POINTED_EVENT, { detail: ref }),
    );
  };
  const over = (event: Event) => report(refAt(chart, event.target));
  const leave = () => report(undefined);
  chart.addEventListener('pointerover', over);
  chart.addEventListener('click', over);
  chart.addEventListener('pointerleave', leave);
  const view = chart.ownerDocument.defaultView;
  const frame = view?.requestAnimationFrame(() => {
    const hovered = chart.querySelectorAll(':hover');
    const innermost = hovered[hovered.length - 1];
    if (innermost !== undefined) report(refAt(chart, innermost));
  });
  return () => {
    if (frame !== undefined) view?.cancelAnimationFrame(frame);
    chart.removeEventListener('pointerover', over);
    chart.removeEventListener('click', over);
    chart.removeEventListener('pointerleave', leave);
  };
}
