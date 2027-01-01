import { compilePlot } from '@opsydyn/foldkit-viz/plot';
import type { PlotSpec } from '@opsydyn/foldkit-viz/plot';
import { Effect } from 'effect';
import { HtmlServer } from 'effect/ui/html';
import { HtmlScene } from 'effect/ui/html/testing';
import { Locator } from 'effect/ui/testing';
import { describe, expect, it } from 'vitest';

import { dependencies } from '../../../tools/gallery-intent';
import { ForwardInspectPointer, InspectChartElement, inspectChart } from './component';
import { init, Message, update } from './core';
import { DIMMED, emphasise, inspectablesOf, readoutOf } from './marks';
import { attachInspect, CLEARED_EVENT, POINTED_EVENT, refAt } from './pointer';
import { prepareBars } from './prepare-bars';

const bars: PlotSpec = {
  width: 300,
  height: 200,
  title: 'Monthly figures',
  data: [
    { month: 'Jan', value: 42 },
    { month: 'Feb', value: 68 },
    { month: 'Mar', value: 55 },
  ],
  marks: [
    // A reference rule has no title: it is drawn first, and never inspected.
    { mark: 'rule', y: { value: 50 } },
    { mark: 'bar', x: 'month', y: 'value', title: 'value' },
  ],
};
const dots: PlotSpec = {
  width: 300,
  height: 200,
  data: [
    { name: 'Alice', years: 2, pay: 50 },
    { name: 'Bob', years: 5, pay: 70 },
  ],
  marks: [{ mark: 'dot', x: 'years', y: 'pay', r: { value: 4 }, title: 'name' }],
};

const step = (by: number) => Message.PressedChartKey({ command: { _tag: 'Step', by } });

describe('inspectable marks', () => {
  it('lists titled graphics in reading order, by where they are drawn', () => {
    const marks = inspectablesOf(compilePlot(bars));
    expect(
      marks.map(({ facet, mark, graphic, spec, title }) => [facet, mark, graphic, spec, title]),
    ).toEqual([
      [0, 1, 0, 1, '42'],
      [0, 1, 1, 1, '68'],
      [0, 1, 2, 1, '55'],
    ]);
    expect(
      inspectablesOf(compilePlot({ ...bars, marks: [{ mark: 'rule', y: { value: 1 } }] })),
    ).toEqual([]);
  });

  it('reads a bare measure with its x, and leaves a descriptive title alone', () => {
    const readouts = (spec: PlotSpec) =>
      inspectablesOf(compilePlot(spec)).map((mark) => readoutOf(spec, mark));
    expect(readouts(bars)).toEqual(['Jan: 42', 'Feb: 68', 'Mar: 55']);
    expect(readouts(dots)).toEqual(['Alice', 'Bob']);
  });

  it('dims the other titled graphics of the active mark, and rings a dot', () => {
    const geometry = compilePlot(bars);
    // The second bar: facet 0, the bar mark (drawn after the rule), graphic 1.
    const feb = { facet: 0, mark: 1, graphic: 1 };
    const opacities = (mark: number) =>
      emphasise(geometry, feb).facets[0]?.marks[mark]?.graphics.map((g) => g.opacity);
    expect(opacities(1)).toEqual([DIMMED, 1, DIMMED]);
    expect(opacities(0)).toEqual(geometry.facets[0]?.marks[0]?.graphics.map((g) => g.opacity));
    expect(inspectablesOf(geometry)[1]?.ring).toBeUndefined();
    expect(inspectablesOf(compilePlot(dots))[0]?.ring?.r).toBe(7);
  });
});

describe('inspect chart update', () => {
  it('points, clears, and ignores a mark the chart does not have', () => {
    const pointed = update(init, Message.PointedMark({ index: 2 }), 3);
    expect(pointed.active).toBe(2);
    expect(update(pointed, Message.ClearedMark(), 3).active).toBeNull();
    expect(update(pointed, Message.PointedMark({ index: -1 }), 3).active).toBeNull();
    expect(update(pointed, Message.PointedMark({ index: 3 }), 3).active).toBeNull();
  });

  it('steps with the keys from rest, wraps at the ends, and clears on Escape', () => {
    const first = update(init, step(1), 3);
    expect(first.active).toBe(0);
    expect(update(init, step(-1), 3).active).toBe(2);
    expect(update({ active: 2 }, step(1), 3).active).toBe(0);
    expect(
      update(first, Message.PressedChartKey({ command: { _tag: 'Clear' } }), 3).active,
    ).toBeNull();
    // A chart with nothing to inspect stays at rest.
    expect(update(init, step(1), 0).active).toBeNull();
  });
});

describe('inspect chart on the page', () => {
  const Chart = inspectChart(bars);
  const chart = Locator.tag('effect-inspect-chart');

  it('renders on the server as the chart at rest, with an empty read-out', async () => {
    const { html } = await Effect.runPromise(HtmlServer.renderToHtml(Chart, {}));
    expect(html).toContain('aria-label="Monthly figures: arrow keys read its values"');
    expect(html.match(/<rect /g)).toHaveLength(3);
    expect(html).not.toContain(`opacity="${DIMMED}"`);
    expect(html).toMatch(/<p[^>]*aria-live="polite"[^>]*><\/p>/);
  });

  it('reads out the mark the pointer rests on, dims the rest, and clears', async () => {
    const run = Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Chart, {});
      scene.expectMount(ForwardInspectPointer({}));
      scene
        .fireElement(InspectChartElement, chart, POINTED_EVENT, { facet: 0, mark: 1, graphic: 1 })
        .expect(Locator.text('Feb: 68'))
        .toExist()
        // The rule is drawn but has no title, so pointing at it clears the read-out.
        .fireElement(InspectChartElement, chart, POINTED_EVENT, { facet: 0, mark: 0, graphic: 0 })
        .expect(Locator.text('Feb: 68'))
        .toBeAbsent()
        .fireElement(InspectChartElement, chart, POINTED_EVENT, { facet: 0, mark: 1, graphic: 2 })
        .expect(Locator.text('Mar: 55'))
        .toExist()
        .fireElement(InspectChartElement, chart, CLEARED_EVENT, {})
        .expect(Locator.text('Mar: 55'))
        .toBeAbsent();
    });
    const scoped = Effect.scoped(run);
    await Effect.runPromise(scoped);
  });

  it('steps through the marks with the arrow keys and leaves other keys alone', async () => {
    const run = Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Chart, {});
      scene.expectMount(ForwardInspectPointer({}));
      scene
        .keydown(chart, 'ArrowRight')
        .expectDefaultPrevented()
        .expect(Locator.text('Jan: 42'))
        .toExist()
        .keydown(chart, 'End')
        .expect(Locator.text('Mar: 55'))
        .toExist()
        .keydown(chart, 'Escape')
        .expect(Locator.text('Mar: 55'))
        .toBeAbsent()
        .keydown(chart, 'Tab')
        .expectDefaultPrevented(false)
        .expectIgnored();
    });
    const scoped = Effect.scoped(run);
    await Effect.runPromise(scoped);
  });
});

describe('pointer forwarding', () => {
  const mounted = async () => {
    const { html } = await Effect.runPromise(HtmlServer.renderToHtml(inspectChart(bars), {}));
    document.body.innerHTML = html;
    // The chart element is the component's root, so the body's first element is it.
    const chart = document.body.firstElementChild ?? document.body;
    const events: Array<unknown> = [];
    chart.addEventListener(POINTED_EVENT, (event) =>
      events.push(event instanceof CustomEvent ? event.detail : event.type),
    );
    chart.addEventListener(CLEARED_EVENT, () => events.push('cleared'));
    return { chart, events, rects: [...chart.querySelectorAll('.plot-mark rect')] };
  };

  it('names a graphic from its element, and nothing from an axis', async () => {
    const { chart, rects } = await mounted();
    expect(chart.localName).toBe('effect-inspect-chart');
    expect(refAt(chart, rects[1] ?? null)).toEqual({ facet: 0, mark: 1, graphic: 1 });
    expect(refAt(chart, chart.querySelector('.plot-axis text'))).toBeUndefined();
    expect(refAt(chart, null)).toBeUndefined();
  });

  it('reports each change once: a new graphic, a tap, and leaving', async () => {
    const { chart, events, rects } = await mounted();
    const detach = attachInspect(chart);
    const over = (target: Element | null | undefined, type = 'pointerover') =>
      target?.dispatchEvent(new Event(type, { bubbles: true }));
    over(rects[0]);
    // Moving within the same bar says nothing new.
    over(rects[0]);
    over(rects[2], 'click');
    over(chart.querySelector('.plot-axis text'));
    over(rects[1]);
    chart.dispatchEvent(new Event('pointerleave'));
    expect(events).toEqual([
      { facet: 0, mark: 1, graphic: 0 },
      { facet: 0, mark: 1, graphic: 2 },
      'cleared',
      { facet: 0, mark: 1, graphic: 1 },
      'cleared',
    ]);
    detach();
    over(rects[0]);
    expect(events).toHaveLength(5);
  });
});

describe('fixed gallery charts', () => {
  it('passes only the accessible label and ordered readouts to the inspector', () => {
    const spec = { ...bars, marks: bars.marks.slice(1) };
    expect(prepareBars(spec).props).toEqual({
      name: 'Monthly figures',
      readouts: ['Jan: 42', 'Feb: 68', 'Mar: 55'],
    });
    expect(() => prepareBars(bars)).toThrow();
    expect(() => prepareBars(dots)).toThrow();
  });
  it('walks shared static chunks only once, even with a back edge', () => {
    const chunks = new Map([
      ['ui/chart.js', ['shared/html.js', 'ui/input.js']],
      ['ui/client.js', ['shared/html.js']],
      ['shared/html.js', ['ui/client.js']],
      ['ui/input.js', []],
      ['ui/lazy.js', []],
    ]);
    const paths = dependencies(['ui/chart.js', 'ui/client.js'], chunks);
    expect(paths).toEqual(['../shared/html.js', 'input.js']);
    expect(paths.map((path) => new URL(path, 'https://cdn.example/base/ui/chart.js').href)).toEqual(
      ['https://cdn.example/base/shared/html.js', 'https://cdn.example/base/ui/input.js'],
    );
  });
});
