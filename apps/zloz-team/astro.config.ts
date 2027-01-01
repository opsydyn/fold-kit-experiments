import effectUi from '@opsydyn/astro-effect-ui';
import { vanillaExtractPlugin } from '@vanilla-extract/vite-plugin';
import { defineConfig } from 'astro/config';

// Alchemy supplies the Cloudflare SSR adapter and private Service Binding.
export default defineConfig({
  output: 'server',
  integrations: [
    effectUi({
      runtime: { server: './src/effect-ui.server.ts', client: './src/effect-ui.client.ts' },
    }),
  ],
  server: { port: 4331 },
  vite: {
    plugins: [vanillaExtractPlugin()],
    // Discover the client runtime and import dependencies before the first interaction.
    // Late discovery reloads the page and closes the native import panel.
    optimizeDeps: {
      include: [
        'effect/reactivity',
        '@effect/ui-devtools',
        '@opsydyn/foldkit-zloz',
        'likec4/generators/likec4',
        '@opsydyn/foldkit-zloz-elk > elkjs/lib/elk.bundled.js',
      ],
    },
    server: {
      // Native SQLite, bundles and logs are runtime state, never HMR source.
      watch: {
        ignored: ['**/.alchemy', '**/.alchemy/**', '**/.wrangler', '**/.wrangler/**'],
      },
    },
  },
  devToolbar: { enabled: false },
});
