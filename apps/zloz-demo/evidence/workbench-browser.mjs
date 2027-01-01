import assert from 'node:assert/strict';

import { expect } from '@playwright/test';

import { withWorkbench } from './workbench-server.mjs';

const runs = Number(process.env.ZLOZ_RUNS ?? 5);
assert(Number.isSafeInteger(runs) && runs > 0);
async function startup(browser, origin) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const session = await page.context().newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 100,
    downloadThroughput: 625000,
    uploadThroughput: 625000,
  });
  await page.addInitScript(() => {
    const watch = new MutationObserver(() => {
      if (document.querySelector('[data-flow-surface]')) {
        performance.mark('canvas');
        watch.disconnect();
      }
    });
    watch.observe(document, { childList: true, subtree: true });
  });
  for (const cache of ['cold', 'warm']) {
    await page.goto(origin);
    await page.locator('[data-flow-surface]').waitFor();
    const report = await page.evaluate(() => {
      const resources = performance
        .getEntriesByType('resource')
        .filter((r) => r.name.endsWith('.js'));
      return {
        canvas: Math.round(performance.getEntriesByName('canvas')[0].startTime),
        js: resources.length,
        bytes: resources.reduce((total, r) => total + r.encodedBodySize, 0),
        transfer: resources.reduce((total, r) => total + r.transferSize, 0),
        files: resources.map((r) => new URL(r.name).pathname),
        hinted: Array.from(
          document.querySelectorAll('link[rel=modulepreload]'),
          (l) => new URL(l.href).pathname,
        ),
      };
    });
    console.log(JSON.stringify({ cache, ...report }));
    assert.equal(new Set(report.files).size, report.js);
    assert.deepEqual(report.hinted.sort(), report.files.sort());
    assert(report.js <= 9 && report.bytes <= 335000, 'initial JS exceeded the baseline budget');
  }
  assert.deepEqual(errors, []);
  await page.close();
}
async function filter(browser, origin) {
  const page = await browser.newPage();
  await page.goto(origin);
  const button = (name) => page.getByRole('button', { name, exact: true });
  await button('Open large workflow (320 nodes)').click();
  await expect(page.locator('[data-flow-node]')).toHaveCount(320);
  await button('Ports').click();
  await page
    .getByRole('combobox', { name: 'New connection source', exact: true })
    .selectOption(JSON.stringify(['load-1-1', 'out']));
  const input = page.getByRole('searchbox', { name: 'Search new connection targets' });
  const select = page.getByRole('combobox', { name: 'New connection target', exact: true });
  await input.focus();
  await page.evaluate(() => {
    let mutations = 0;
    new MutationObserver((records) => {
      mutations += records.length;
    }).observe(document.querySelector('[data-flow-surface]'), {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    document.addEventListener(
      'input',
      () => {
        mutations = 0;
        const start = performance.now();
        requestAnimationFrame(() =>
          requestAnimationFrame(() =>
            performance.mark('filtered', {
              detail: {
                ms: Math.round(performance.now() - start),
                mutations,
                count: document.querySelector('[aria-label="New connection target"]').options
                  .length,
              },
            }),
          ),
        );
      },
      true,
    );
  });
  for (let i = 0; i < runs * 2; i++) {
    const query = i % 2 === 0 ? 'load-1-1' : '';
    await input.fill(query);
    await page.waitForFunction((n) => performance.getEntriesByName('filtered').length > n, i);
    const sample = await page.evaluate(
      () => performance.getEntriesByName('filtered').at(-1).detail,
    );
    console.log(JSON.stringify({ query, ...sample }));
    await expect(select.locator('option')).toHaveCount(query ? 9 : 321);
    await expect(input).toBeFocused();
    assert.equal(sample.mutations, 0);
  }
  await page.close();
}
async function mobile(browser, origin) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await page.goto(origin);
  const surface = page.locator('[data-flow-surface]');
  await surface.waitFor();
  const width = await surface.evaluate((el) => el.getBoundingClientRect().width);
  console.log(JSON.stringify({ mobileCanvas: width }));
  assert(width >= 320, 'Mobile canvas needs at least 320px');
  const toggle = page.getByRole('button', { name: 'Show controls', exact: true });
  await toggle.tap();
  const hide = page.getByRole('button', { name: 'Hide controls', exact: true });
  await expect(hide).toHaveAttribute('aria-expanded', 'true');
  await hide.press('Enter');
  await expect(toggle).toBeFocused();
  await expect(surface.locator('[data-flow-node]')).toHaveCount(3);
  await page.close();
}
async function recovery(browser, origin) {
  const page = await browser.newPage();
  const html = await (await page.request.get(origin)).text();
  const entry = html.match(/component-url="([^"]+)"/)?.[1];
  assert(entry);
  const url = new URL(entry, origin).href;
  await page.route(url, (r) => r.abort());
  await page.goto(origin);
  const retry = page.getByRole('link', { name: 'Reload workbench' });
  await expect(retry).toBeVisible({ timeout: 12000 });
  await page.unrouteAll();
  await retry.click();
  await expect(page.locator('[data-flow-surface]')).toBeVisible();
  await expect(retry).toBeHidden();
  await page.close();

  // Slow success must dismiss recovery without a second navigation.
  const slow = await browser.newPage();
  const gate = Promise.withResolvers();
  await slow.route(url, async (route) => {
    await gate.promise;
    await route.continue();
  });
  await slow.goto(origin, { waitUntil: 'commit' });
  const delayed = slow.getByRole('link', { name: 'Reload workbench' });
  await expect(delayed)
    .toBeVisible({ timeout: 12000 })
    .finally(() => gate.resolve());
  await expect(slow.locator('[data-flow-surface]')).toBeVisible();
  await expect(delayed).toBeHidden();
  await slow.close();

  const disabled = await browser.newPage({ javaScriptEnabled: false });
  await disabled.goto(origin);
  await expect(disabled.locator('noscript p')).toBeVisible();
  await expect(disabled.locator('noscript p')).toHaveText(
    'Enable JavaScript to edit the workflow.',
  );
  await expect(disabled.getByRole('link', { name: 'Reload workbench' })).toBeHidden();
  await disabled.close();
}
await withWorkbench(async (browser, origin) => {
  console.log(JSON.stringify({ chromium: browser.version(), runs }));
  for (let i = 0; i < runs; i++) await startup(browser, origin);
  await filter(browser, origin);
  await mobile(browser, origin);
  await recovery(browser, origin);
});
