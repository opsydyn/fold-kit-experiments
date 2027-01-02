// Run after the demo build. Compare the same browser and build source.
import assert from 'node:assert/strict';

import { withWorkbench } from './workbench-server.mjs';
// The existing wall-clock probes include browser automation and frame waits.
// Time the revision mutation separately, starting inside the browser.
async function measureHistory(page, node, undo, before) {
  const fixture = page.locator('[data-qualification-revision]');
  const initial = Number(await fixture.getAttribute('data-qualification-revision'));
  await fixture.evaluate((root) => {
    let start;
    const begin = (event) => {
      // A release can also synthesize a click. Only the Undo button starts
      // a click sample, and its pointerup must not start a drag sample.
      const undoClick = event.target.closest?.('button')?.textContent.trim() === 'Undo';
      if (event.type === 'click' ? undoClick : !undoClick) start = performance.now();
    };
    window.addEventListener('pointerup', begin, true);
    window.addEventListener('click', begin, true);
    new MutationObserver(() => {
      if (start === undefined) return;
      performance.mark('history-change', { detail: performance.now() - start });
      start = undefined;
    }).observe(root, { attributes: true, attributeFilter: ['data-qualification-revision'] });
  });
  const samples = 10;
  for (let i = 0; i < samples; i++) {
    const handle = await page.locator('[data-flow-handle="n1"]').first().boundingBox();
    assert(handle);
    const x = handle.x + handle.width / 2,
      y = handle.y + handle.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 30, y);
    await page.waitForFunction(
      (x) => parseFloat(document.querySelector('[data-flow-node="n1"]').style.left) > x,
      before,
    );
    await page.mouse.up();
    const revision = initial + 2 * i + 1;
    await page
      .locator('[data-qualification-revision="' + revision + '"][data-qualification-history="1"]')
      .waitFor();
    assert((await node.evaluate((el) => parseFloat(el.style.left))) > before);
    await undo.click();
    await page
      .locator(
        '[data-qualification-revision="' + (revision + 1) + '"][data-qualification-history="0"]',
      )
      .waitFor();
    assert.equal(await node.evaluate((el) => parseFloat(el.style.left)), before);
  }
  const times = await page.evaluate(() =>
    performance.getEntriesByName('history-change').map((mark) => mark.detail),
  );
  assert.equal(times.length, samples * 2);
  const summary = (parity) => {
    const sorted = times.filter((_, i) => i % 2 === parity).sort((a, b) => a - b);
    return {
      medianMs: Number(((sorted[samples / 2 - 1] + sorted[samples / 2]) / 2).toFixed(1)),
      maxMs: Number(sorted.at(-1).toFixed(1)),
    };
  };
  return { samples, release: summary(0), undo: summary(1) };
}

async function checkBoundaryDrag(page, undo) {
  const fixture = page.locator('[data-qualification-revision]');
  const revision = Number(await fixture.getAttribute('data-qualification-revision'));
  const left = () =>
    page
      .locator('[data-flow-node]')
      .evaluateAll((nodes) =>
        Object.fromEntries(
          nodes.map((node) => [node.dataset.flowNode, parseFloat(node.style.left)]),
        ),
      );
  const before = await left();
  const drag = async () => {
    const box = await page.locator('[data-flow-handle="n0"]').boundingBox();
    assert(box);
    const x = box.x + 80,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 45, y, { steps: 5 });
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    return left();
  };
  const preview = await drag();
  assert.equal(preview.n0 - before.n0, 60);
  for (const [id, x] of Object.entries(before))
    assert.equal(preview[id] - x, Number(id.slice(1)) < 50 ? 60 : 0, id);
  await page.mouse.up();
  await page.locator('[data-qualification-history="1"]').waitFor();
  assert.deepEqual(await left(), preview);
  await undo.click();
  await page.locator('[data-qualification-history="0"]').waitFor();
  assert.deepEqual(await left(), before);
  await page.getByRole('button', { name: 'Toggle protection' }).click();
  assert.deepEqual(await drag(), before);
  await page.mouse.up();
  await page
    .getByText('Qualification policy protects movement.', { exact: false })
    .first()
    .waitFor({ timeout: 3000 });
  assert.deepEqual(await left(), before);
  assert.equal(Number(await fixture.getAttribute('data-qualification-revision')), revision + 2);
  assert.equal(await fixture.getAttribute('data-qualification-history'), '0');
  console.log(
    JSON.stringify({
      boundary: 'n0',
      rendered: Object.keys(before).length,
      protectedRelease: 'blocked',
    }),
  );
}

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
    const historyToDom = await measureHistory(page, node, undo, before);
    const sorted = frames.sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        scenario,
        sustained,
        historyToDom,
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
    if (scenario === '1000-nested') await checkBoundaryDrag(page, undo);
    await page.close();
  }
  assert.deepEqual(errors, []);
});
