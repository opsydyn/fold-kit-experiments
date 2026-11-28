import { Component } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { Data } from 'effect';

export class IslandRendererError extends Data.TaggedError('IslandRendererError')<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

export type IslandProps = object;

export type IslandComponent = Component.Members<
  string,
  IslandProps,
  unknown,
  never,
  never,
  Html.Host,
  Html.Elements
>;

export function asIslandComponent(value: Component.Any): IslandComponent {
  if (!Component.isComponent(value)) {
    throw new IslandRendererError({ message: 'Expected an Effect UI component.' });
  }
  // SAFETY: Astro hands the renderer its detected component and serialized props.
  // The HTML host checks the vocabulary when it renders the component.
  return value as Component.Any & IslandComponent;
}

/**
 * What a component still needs once the HTML host and `Provided` are taken away.
 * Requirements typed as `any` are let through, since nothing can be read from them.
 */
type Missing<C, Provided> = Exclude<Component.Requirements<C>, Html.Host | Provided>;

/** Nothing for a component whose services are all provided, and a named error otherwise. */
export type Accepted<C, Provided = never> = 0 extends 1 & Component.Requirements<C>
  ? unknown
  : [Missing<C, Provided>] extends [never]
    ? unknown
    : { readonly 'astroComponent: no island runtime provides': Missing<C, Provided> };

/** What Astro sees: a component that takes these props. */
export type AstroComponent<C> = (props: Component.Props<C>) => void;

/** The component as Astro sees it. Only the renderer calls the original view. */
export function toAstro<C>(component: Component.Any): AstroComponent<C> {
  // SAFETY: Astro dispatches to the Effect UI renderer with these props, and the
  // renderer reads the Effect UI component back from the same value.
  // oxlint-disable-next-line anti-slop/no-chained-type-assertions -- The two hosts expose different call signatures.
  return component as unknown as AstroComponent<C>;
}

/**
 * Describes the props Astro passes while preserving the component the renderer detects.
 * A component that needs a service is a type error here: declare the services with
 * `defineIslands` and use the `astroComponent` it returns.
 */
export function astroComponent<C extends Component.Any>(
  component: C & Accepted<C>,
): AstroComponent<C> {
  return toAstro<C>(component);
}
