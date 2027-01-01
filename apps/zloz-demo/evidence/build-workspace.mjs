// Explicit benchmark build only. Production and the default demo resolve the catalogue archive.
import { fileURLToPath } from 'node:url';

import { build } from 'astro';

const folder = fileURLToPath(new URL('../../../packages/foldkit-zloz/dist/', import.meta.url));
await build({
  root: fileURLToPath(new URL('../', import.meta.url)),
  outDir: './evidence/dist/',
  vite: {
    resolve: {
      alias: [
        { find: /^@opsydyn\/foldkit-zloz$/, replacement: folder + 'index.mjs' },
        { find: /^@opsydyn\/foldkit-zloz\/effect-ui$/, replacement: folder + 'effect-ui.mjs' },
        { find: /^@opsydyn\/foldkit-zloz\/effect-ui\.css$/, replacement: folder + 'effect-ui.css' },
      ],
    },
  },
});
