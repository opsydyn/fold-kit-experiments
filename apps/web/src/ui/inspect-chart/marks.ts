import { rowsOf } from '@opsydyn/foldkit-viz/plot';
import type { Graphic, PlotGeometry, PlotSpec } from '@opsydyn/foldkit-viz/plot';
import { Schema } from 'effect';

/**
 * Which of a compiled plot's graphics a reader can inspect, and how the chart
 * looks while one is active. Pure: the component keeps the active mark in its
 * Model and draws from it.
 */

/**
 * One graphic by where it is drawn: its facet's position in the plot, its
 * mark's position in the facet, and its own position in the mark. These are
 * the positions of their elements in the rendered SVG, so the pointer
 * forwarder can name a graphic from the element under the pointer.
 */
export type MarkRef = Readonly<{ facet: number; mark: number; graphic: number }>;

/** A graphic a reader can inspect: one with a title, which is what it reads as. */
export type Inspectable = MarkRef &
  Readonly<{
    /** The mark's index in the spec. */
    spec: number;
    key: string;
    title: string;
    /** A ring to draw round a dot; undefined for shapes that dimming alone marks. */
    ring: Readonly<{ x: number; y: number; r: number }> | undefined;
  }>;

const titleOf = (g: Graphic): string | undefined =>
  g.title === undefined || g.title === '' ? undefined : g.title;

const ringOf = (g: Graphic): Inspectable['ring'] =>
  g.kind === 'circle' ? { x: g.cx, y: g.cy, r: g.r + 3 } : undefined;

/**
 * Every graphic with a title, in reading order: facet by facet, mark by mark,
 * in the order each mark draws them. The keyboard steps in this order.
 */
export function inspectablesOf(geometry: PlotGeometry): ReadonlyArray<Inspectable> {
  return geometry.facets.flatMap((facet, facetAt) =>
    facet.marks.flatMap((mark, markAt) =>
      mark.graphics.flatMap((g, graphic): ReadonlyArray<Inspectable> => {
        const title = titleOf(g);
        return title === undefined
          ? []
          : [
              {
                facet: facetAt,
                mark: markAt,
                graphic,
                spec: mark.index,
                key: g.key,
                title,
                ring: ringOf(g),
              },
            ];
      }),
    ),
  );
}

/** A ref as one string, to look an inspectable up by where it is drawn. */
export const refKey = (ref: MarkRef): string => `${ref.facet}|${ref.mark}|${ref.graphic}`;

/** Opacity factor for the inspectable graphics beside the active one. */
export const DIMMED = 0.35;

/**
 * The geometry with one graphic standing out: the other inspectable graphics
 * of its mark are dimmed. Graphics without a title (a box plot's whiskers, a
 * tree's links) keep their opacity, so only what could have been chosen recedes.
 */
export function emphasise(geometry: PlotGeometry, active: MarkRef): PlotGeometry {
  return {
    ...geometry,
    facets: geometry.facets.map((facet, facetAt) =>
      facetAt !== active.facet
        ? facet
        : {
            ...facet,
            marks: facet.marks.map((mark, markAt) =>
              markAt !== active.mark
                ? mark
                : {
                    ...mark,
                    graphics: mark.graphics.map((g, graphic) =>
                      graphic === active.graphic || titleOf(g) === undefined
                        ? g
                        : { ...g, opacity: g.opacity * DIMMED },
                    ),
                  },
            ),
          },
    ),
  };
}

const isText = Schema.is(Schema.String);

/**
 * What a mark reads as: its title. A title that is only the measure (a bar
 * titled by its `y` field reads "42") is given its `x` first ("Jan: 42"),
 * when the mark's key names the row it was drawn from.
 */
export function readoutOf(spec: PlotSpec, mark: Inspectable): string {
  const drawn = spec.marks[mark.spec];
  if (drawn === undefined || !('x' in drawn) || !('y' in drawn)) return mark.title;
  const { x, y, title } = drawn;
  if (!isText(x) || !isText(y) || title !== y) return mark.title;
  const [owner, position] = mark.key.split(':').map(Number);
  if (owner !== mark.spec || position === undefined || !Number.isInteger(position)) {
    return mark.title;
  }
  const label = rowsOf(drawn.data ?? spec.data ?? [])[position]?.[x];
  return label === undefined || label === null ? mark.title : `${String(label)}: ${mark.title}`;
}
