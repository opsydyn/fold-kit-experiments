import { fileURLToPath } from 'node:url';

import type { AstroIntegration } from 'astro';

export type EffectUiOptions = { readonly interaction?: boolean };

const extension = import.meta.url.endsWith('.ts') ? 'ts' : 'mjs';

function entrypoint(name: 'client' | 'server' | 'directive-interaction'): string {
  return fileURLToPath(new URL(`./${name}.${extension}`, import.meta.url));
}

/**
 * The `client:interaction` attribute, for Astro's type check. Astro 5, 6 and 7 all read
 * custom directives from `Astro.ClientDirectives`.
 */
const directiveTypes = `declare namespace Astro {
  interface ClientDirectives {
    /**
     * Hydrate when a reader first presses, focuses or types in the island and, with
     * \`hover\`, when a mouse pointer enters it. \`preload\` fetches the island's code
     * ahead of that, when the browser is idle or the island nears the viewport.
     */
    'client:interaction'?:
      | boolean
      | { readonly hover?: boolean; readonly preload?: 'idle' | 'visible' };
  }
}
`;

/**
 * Effect and Effect UI are prebundled up front, so the dev server does not find them on
 * the first island and reload the page, and are resolved once, so the renderer and the
 * app's components share one copy of each.
 */
const vite = {
  optimizeDeps: { include: ['effect', '@effect/ui', '@effect/ui/html'] },
  resolve: { dedupe: ['effect', '@effect/ui'] },
};

export default function effectUi({ interaction = true }: EffectUiOptions = {}): AstroIntegration {
  return {
    name: 'astro-effect-ui',
    hooks: {
      'astro:config:done': ({ injectTypes }) => {
        if (interaction) {
          injectTypes({ filename: 'client-directives.d.ts', content: directiveTypes });
        }
      },
      'astro:config:setup': ({ addClientDirective, addRenderer, updateConfig }) => {
        updateConfig({ vite });
        if (interaction) {
          addClientDirective({
            name: 'interaction',
            entrypoint: entrypoint('directive-interaction'),
          });
        }
        addRenderer({
          name: 'astro-effect-ui',
          serverEntrypoint: entrypoint('server'),
          clientEntrypoint: entrypoint('client'),
        });
      },
    },
  };
}
