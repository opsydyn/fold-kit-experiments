// Run after the demo build. Compare the same browser and build source.
import assert from 'node:assert/strict';

import { withWorkbench } from './workbench-server.mjs';
await withWorkbench(async (browser, origin) => {
  const errors = [];
  for (const scenario of ['100-flat', '100-nested', '1000-flat', '1000-nested']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.on('pageerror', (error) => errors.push(String(error).slice(0, 200)));
    page.on(
      'console',
      (message) => message.type() === 'error' && errors.push(message.text().slice(0, 200)),
    );
    await page.goto(`${origin}/qualification/${scenario}/`);
    await page.locator('astro-island:not([ssr]) [data-flow-node="n1"]').waitFor();
    const node = page.locator('[data-flow-node="n1"]');
    const left = () => node.evaluate((e) => parseFloat(e.style.left));
    const before = await left();
    const box = await page.locator('[data-flow-handle="n1"]').first().boundingBox();
    if (!box) throw new Error('no node');
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await node.evaluate((el) => {
      let last = el.style.left;
      let input;
      window.addEventListener(
        'pointermove',
        () => {
          input = performance.now();
        },
        true,
      );
      new MutationObserver(() => {
        if (input !== undefined && el.style.left !== last) {
          last = el.style.left;
          performance.mark('node-moved', { detail: performance.now() - input });
          input = undefined;
        }
      }).observe(el, { attributes: true, attributeFilter: ['style'] });
    });
    const frames = [];
    const FRAMES = scenario.startsWith('100-') ? 30 : 8;
    for (let frame = 1; frame <= FRAMES; frame += 1) {
      const started = performance.now();
      await page.mouse.move(x + frame * 3, y);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => resolve(null))),
      );
      frames.push(performance.now() - started);
    }
    const changes = await page.evaluate(() =>
      performance
        .getEntriesByName('node-moved')
        .map((mark) => mark.detail)
        .sort((a, b) => a - b),
    );
    assert(changes.length > 0, 'Expected a visible preview before pointer release');
    const release = performance.now();
    await page.mouse.up();
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    const releaseMs = Math.round(performance.now() - release);
    const moved = await left();
    assert(moved > before, 'drag did not move n1');
    const undo = page.getByRole('button', { name: 'Undo', exact: true });
    const started = performance.now();
    await undo.click();
    await page.waitForFunction(
      (x) => parseFloat(document.querySelector('[data-flow-node="n1"]').style.left) === x,
      before,
    );
    const undoMs = Math.round(performance.now() - started);
    // Keep Playwright's real pointer stream moving without an extra animation
    // callback per sample. Measure visible updates separately from driver steps.
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.evaluate(() => performance.clearMarks('node-moved'));
    await page.mouse.move(x + 90, y, { steps: 30 });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve())));
    const sustained = await page.evaluate(() => {
      const marks = performance.getEntriesByName('node-moved');
      const intervals = marks
        .slice(1)
        .map((m, i) => m.startTime - marks[i].startTime)
        .sort((a, b) => a - b);
      const median = intervals[Math.floor(intervals.length / 2)];
      return {
        updates: marks.length,
        medianMs: Math.round(median),
        maxMs: Math.round(intervals.at(-1)),
      };
    });
    assert(sustained.updates >= 2, 'Expected a sustained preview');
    await page.mouse.up();
    await page.waitForFunction(
      (x) => parseFloat(document.querySelector('[data-flow-node="n1"]').style.left) > x,
      before,
    );
    await undo.click();
    await page.waitForFunction(
      (x) => parseFloat(document.querySelector('[data-flow-node="n1"]').style.left) === x,
      before,
    );
    const sorted = frames.sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        scenario,
        sustained,
        frames: FRAMES,
        medianMs: Math.round((sorted[FRAMES / 2] + sorted[FRAMES / 2 - 1]) / 2),
        maxMs: Math.round(sorted.at(-1)),
        previewUpdates: changes.length,
        inputToDomMedianMs: Number(changes[Math.floor(changes.length / 2)].toFixed(1)),
        releaseMs,
        undoMs,
        moved,
      }),
    );
    await page.close();
  }
  assert.deepEqual(errors, []);
});
