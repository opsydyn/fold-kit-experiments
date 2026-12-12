import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'opsydyn-web',
    compatibilityDate: '2026-12-01',
    observability: { enabled: true },
  },
});
