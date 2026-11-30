// A real drag on the built qualification routes, in Chromium.
// Build and serve the demo first:
//   (cd apps/zloz-demo && bun run build && bunx astro preview --host 127.0.0.1 --port 4391)
// then, from the repository root: bun apps/zloz-demo/evidence/group-drag-frame-browser.ts
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:4391';
const browser = await chromium.launch();
const errors: string[] = [];
for (const scenario of ['100-flat', '1000-flat']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 200)));
  page.on(
    'console',
    (message) => message.type() === 'error' && errors.push(message.text().slice(0, 200)),
  );
  await page.goto(`${origin}/qualification/${scenario}/`);
  await page.locator('astro-island:not([ssr]) [data-flow-node="n1"]').waitFor();
  const box = await page.locator('[data-flow-handle="n1"]').first().boundingBox();
  if (!box) throw new Error('no node');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  const frames: number[] = [];
  const FRAMES = scenario === '100-flat' ? 30 : 8;
  for (let frame = 1; frame <= FRAMES; frame += 1) {
    const started = performance.now();
    await page.mouse.move(x + frame * 3, y);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(null))));
    frames.push(performance.now() - started);
  }
  await page.mouse.up();
  await page.waitForTimeout(scenario === '100-flat' ? 500 : 3000);
  const moved = (await page.locator('[data-flow-node="n1"]').getAttribute('style'))?.slice(0, 22);
  const sorted = [...frames].sort((a, b) => a - b);
  console.log(scenario, {
    frames: FRAMES,
    medianMs: Math.round(sorted[Math.floor(sorted.length / 2)]!),
    maxMs: Math.round(sorted.at(-1)!),
    nodeAfterRelease: moved,
  });
  await page.close();
}
console.log('errors', errors.slice(0, 4));
await browser.close();
