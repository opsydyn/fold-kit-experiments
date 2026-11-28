import effectUi from '@opsydyn/astro-foldkit';
import { defineConfig } from 'astro/config';

export default defineConfig({
  integrations: [
    effectUi({
      runtime: { server: './src/effect-ui.server.ts', client: './src/effect-ui.client.ts' },
    }),
  ],
});
