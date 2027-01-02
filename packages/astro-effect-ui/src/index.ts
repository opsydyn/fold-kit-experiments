import { statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { AstroIntegration } from 'astro';

export type EffectUiOptions = {
  readonly interaction?: boolean;
  /**
   * Modules that describe what islands share, as paths from the project root. Each
   * default-exports what `serverRuntime` or `clientRuntime` of `defineIslands` returns.
   */
  readonly runtime?: { readonly server?: string; readonly client?: string };
};

type Side = 'client' | 'server';

const extension = import.meta.url.endsWith('.ts') ? 'ts' : 'mjs';

function entrypoint(name: Side | 'directive-interaction'): string {
  return fileURLToPath(new URL(`./${name}.${extension}`, import.meta.url));
}

const factories = { client: 'makeClientRenderer', server: 'makeServerRenderer' } as const;

/** A path as an import specifier, whatever the platform's separator. */
const specifier = (path: string) => JSON.stringify(path.replaceAll('\\', '/'));

/**
 * The renderer entry for one side when the app has a runtime module for it: this
 * package's renderer, made with that module's default export.
 */
function entryWith(side: Side, runtime: string): string {
  const factory = factories[side];
  return `import { ${factory} } from ${specifier(entrypoint(side))};
import runtime from ${specifier(runtime)};

const renderer = ${factory}(runtime);
${side === 'server' ? 'if (import.meta.hot) import.meta.hot.dispose(() => renderer.dispose());' : ''}
export default renderer;
`;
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
 * Effect and its UI entries are prebundled up front, so the dev server does not find them on
 * the first island and reload the page, and are resolved once, so the renderer and the
 * app's components share one copy. Vite can discover either package's `/component`
 * entry on the first interaction. Serve both ESM entry points directly to avoid
 * reloading the page and losing that input.
 */
const vite = {
  optimizeDeps: {
    include: ['effect', 'effect/ui', 'effect/ui/html'],
    exclude: ['@opsydyn/astro-effect-ui', '@opsydyn/astro-foldkit'],
  },
  resolve: { dedupe: ['effect'] },
};

export default function effectUi({
  interaction = true,
  runtime = {},
}: EffectUiOptions = {}): AstroIntegration {
  return {
    name: 'astro-effect-ui',
    hooks: {
      'astro:config:done': ({ injectTypes }) => {
        if (interaction) {
          injectTypes({ filename: 'client-directives.d.ts', content: directiveTypes });
        }
      },
      'astro:config:setup': ({
        addClientDirective,
        addRenderer,
        config,
        createCodegenDir,
        updateConfig,
      }) => {
        updateConfig({ vite });
        if (interaction) {
          addClientDirective({
            name: 'interaction',
            entrypoint: entrypoint('directive-interaction'),
          });
        }
        // A side with a runtime module gets a generated entry that applies it. Astro
        // loads a renderer's entries by path, so nothing else can reach them.
        const entryFor = (side: Side): string => {
          const module = runtime[side];
          if (module === undefined) return entrypoint(side);
          const normalized = module.replaceAll('\\', '/');
          const opposite = side === 'client' ? 'server' : 'client';
          if (normalized.split('/').at(-1)?.split('.').includes(opposite)) {
            throw new Error(`[astro-effect-ui] runtime.${side} cannot use a ${opposite} module.`);
          }
          const source = new URL(normalized, config.root);
          if (
            source.protocol !== 'file:' ||
            !statSync(source, { throwIfNoEntry: false })?.isFile()
          ) {
            throw new Error(
              `[astro-effect-ui] runtime.${side} must point to an existing file relative to the Astro project root.`,
            );
          }
          const file = new URL(`${side}-entry.mjs`, createCodegenDir());
          writeFileSync(file, entryWith(side, fileURLToPath(source)));
          return fileURLToPath(file);
        };
        addRenderer({
          name: 'astro-effect-ui',
          serverEntrypoint: entryFor('server'),
          clientEntrypoint: entryFor('client'),
        });
      },
    },
  };
}
