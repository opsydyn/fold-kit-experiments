import type { Duration, Effect, Layer } from 'effect';
/* oxlint-disable linteffect/no-manual-effect-channels, linteffect/no-effect-type-alias -- A runtime description is public API: its Layer and hook are typed by the app's services. */
import type { Component } from 'effect/ui';
import type { BrowserHost, Html } from 'effect/ui/html';

import { toAstro, type Accepted, type AstroComponent } from './component';

/** An island whose component failed: as it started (`activate`) or later (`run`). */
export type IslandFailure = Readonly<{ error: unknown; phase: 'activate' | 'run' }>;

/** What Effect UI shows in a root's place when the root fails, as `BrowserHost.mount` takes it. */
export type IslandFallback = NonNullable<BrowserHost.MountOptions<Html.Elements>['fallback']>;

/** The Layer of a runtime: required as soon as the app's islands declare a service. */
type Wiring<Services> = [Services] extends [never]
  ? { readonly layer?: Layer.Layer<never, unknown> }
  : { readonly layer: Layer.Layer<Services, unknown> };

/** What every server render shares. */
export type ServerRuntime<Services = never> = Wiring<Services> &
  Readonly<{
    /** Startup deadline for the shared server Layer. Defaults to budget or 500 ms. */
    startupBudget?: Duration.Input;
    /** How long a render waits for component Layers and queries. Effect UI's default is 500 ms. */
    budget?: Duration.Input;
  }>;

/** What every island on a page shares. */
export type ClientRuntime<Services = never> = Wiring<Services> &
  Readonly<{
    /** Choose reset for components that previously relied on remounting. */
    propsChange?: 'preserve' | 'reset';
    /** Shown in place of an island that failed. Without it the island keeps its earlier markup. */
    fallback?: IslandFallback;
    /** Run in the page's runtime when an island fails, as well as the `effect-ui:error` event. */
    onError?: (failure: IslandFailure) => Effect.Effect<void, never, Services>;
  }>;

/** A server runtime as the renderer receives it: checked where it was defined. */
export type AnyServerRuntime = ServerRuntime;

/** A client runtime as the renderer receives it, whatever services its hook uses. */
export type AnyClientRuntime = Omit<ClientRuntime, 'onError'> &
  Readonly<{ onError?: (failure: IslandFailure) => Effect.Effect<void, never, unknown> }>;

/**
 * Names the services an app's islands may use, once. Both runtimes must then provide
 * them, and `astroComponent` accepts a component only if they cover what it needs.
 *
 * ```ts
 * export const islands = defineIslands<DeleteTodo | Flags>();
 * ```
 */
export function defineIslands<Services = never>() {
  return {
    astroComponent: <C extends Component.Any>(
      component: C & Accepted<C, Services>,
    ): AstroComponent<C> => toAstro<C>(component),
    serverRuntime: (runtime: ServerRuntime<Services>): ServerRuntime<Services> => runtime,
    clientRuntime: (runtime: ClientRuntime<Services>): ClientRuntime<Services> => runtime,
  };
}
