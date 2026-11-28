/**
 * The `client:interaction` directive `@opsydyn/astro-effect-ui` registers: hydrate
 * an island when a reader first presses, focuses or types in it, and, with
 * `hover`, when a mouse pointer enters it. The published renderer does not
 * declare it yet; this can go once it injects the type itself.
 */
declare namespace Astro {
  interface ClientDirectives {
    'client:interaction'?: boolean | { readonly hover?: boolean };
  }
}
