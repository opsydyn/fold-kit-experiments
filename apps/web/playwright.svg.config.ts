import { defineConfig } from '@playwright/test';

// The SVG namespace check, in each engine CI installs. See e2e/svg-namespace.spec.ts.
const url = 'http://127.0.0.1:4373';

export default defineConfig({
  testDir: './e2e',
  testMatch: 'svg-namespace.spec.ts',
  reporter: [['list']],
  workers: 1,
  use: {
    baseURL: url,
    viewport: { width: 1365, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: 'bunx --no-install astro dev --host 127.0.0.1 --port 4373 --ignore-lock',
    env: { ASTRO_DEV_BACKGROUND: '1' },
    url: `${url}/comparison`,
    reuseExistingServer: false,
    timeout: 120000,
  },
});
