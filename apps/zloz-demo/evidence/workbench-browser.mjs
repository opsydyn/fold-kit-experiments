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
    assert(report.js <= 8 && report.bytes < 250000, 'initial JS exceeded the editor budget');
  }
  assert.deepEqual(errors, []);
  await page.close();
}
async function tools(browser, origin) {
  const page = await browser.newPage();
  const gate = Promise.withResolvers();
  const requests = [];
  await page.route('**/tools.*.js', async (route) => {
    requests.push(route.request().url());
    await gate.promise;
    await route.continue();
  });
  await page.goto(origin);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const nodes = page.locator('[data-flow-node]');
  await expect(nodes.first()).toBeVisible();
  const count = await nodes.count();
  await button('Add node').click();
  await expect(nodes).toHaveCount(count + 1);
  assert.equal(requests.length, 0);
  await button('History').click();
  await expect(page.getByText('Loading tools…')).toBeVisible();
  await button('Add node').click();
  await expect(nodes).toHaveCount(count + 2);
  gate.resolve();
  await expect(page.getByText(/Diagram changed while loading/)).toBeVisible();
  await expect(button('Diagram')).toHaveAttribute('aria-pressed', 'true');
  for (const name of [
    'History',
    'SVG export',
    'PNG export',
    'Review packets',
    'Domain review',
    'Diagram',
  ]) {
    await button(name).click();
    await expect(button(name)).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(nodes).toHaveCount(count + 2);
  assert.equal(requests.length, 1);
  console.log(
    JSON.stringify(
      await page.evaluate(() => {
        const extra = performance
          .getEntriesByType('resource')
          .filter(
            (r) =>
              r.name.endsWith('.js') &&
              !document.querySelector(
                'link[rel=modulepreload][href="' + new URL(r.name).pathname + '"]',
              ),
          );
        return {
          tools: extra.map((r) => new URL(r.name).pathname),
          bytes: extra.reduce((sum, r) => sum + r.encodedBodySize, 0),
        };
      }),
    ),
  );
  await page.close();

  const blocked = await browser.newPage();
  await blocked.route('**/tools.*.js', (route) => route.abort());
  await blocked.goto(origin);
  await blocked.getByRole('button', { name: 'History', exact: true }).click();
  await expect(blocked.getByText(/Tools unavailable/)).toBeVisible();
  await blocked.getByRole('button', { name: 'Add node', exact: true }).click();
  await expect(blocked.locator('[data-flow-node]')).toHaveCount(count + 1);
  await blocked.unroute('**/tools.*.js');
  const history = blocked.getByRole('button', { name: 'History', exact: true });
  await history.click();
  await expect(history).toHaveAttribute('aria-pressed', 'true');
  await expect(blocked.getByText(/Tools unavailable/)).toHaveCount(0);
  await expect(blocked.locator('[data-flow-node]')).toHaveCount(count + 1);
  await blocked.close();
}

async function secondaryRoutes(browser, origin) {
  for (const path of ['connections', 'history', 'groups']) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(origin + '/' + path + '/');
    await expect(page.locator('astro-island:not([ssr]) [data-flow-surface]').first()).toBeVisible();
    assert.deepEqual(errors, []);
    await page.close();
  }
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
    reducedMotion: 'reduce',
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
  const download = Promise.withResolvers();
  await page.route('**/tools.*.js', async (route) => {
    await download.promise;
    await route.continue();
  });
  const selected = surface.locator('[data-flow-handle="source"]').first();
  await selected.press('Enter');
  await expect(selected).toHaveAttribute('aria-pressed', 'true');
  await toggle.tap();
  const hide = page.getByRole('button', { name: 'Hide controls', exact: true });
  await expect(hide).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('link', { name: 'Skip to canvas' })).toHaveAttribute(
    'href',
    '#flow-demo-surface',
  );
  const search = page.locator('input[type=search]:visible').first();
  await search.press('Escape');
  await expect(search).toBeFocused();
  await expect(hide).toBeVisible();
  const expanded = await surface.boundingBox();
  console.log(JSON.stringify({ expanded }));
  assert(expanded.width >= 320 && expanded.height >= 240, JSON.stringify(expanded));
  const ports = page.getByRole('button', { name: 'Ports', exact: true });
  await ports.press('Enter');
  await expect(page.getByText('Loading tools…')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  download.resolve();
  await expect(page.getByText('Loading tools…')).toHaveCount(0);
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Enter');
  await ports.press('Enter');
  await expect(ports).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await expect(selected).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(ports).toHaveAttribute('aria-pressed', 'true');
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    const controls = page.locator('.workbench-sidebar-content');
    await expect(controls).toBeVisible();
    const bounds = await surface.boundingBox();
    assert(bounds.width >= 300 && bounds.height >= 180, JSON.stringify(bounds));
    assert(await controls.evaluate((el) => el.scrollWidth <= el.clientWidth));
    await expect(selected).toHaveAttribute('aria-pressed', 'true');
  }
  await hide.press('Enter');
  await expect(toggle).toBeFocused();
  await expect(surface.locator('[data-flow-node]')).toHaveCount(3);
  await page.getByRole('link', { name: 'Skip to canvas' }).press('Enter');
  await expect(surface).toBeFocused();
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
  await tools(browser, origin);
  await secondaryRoutes(browser, origin);
  await filter(browser, origin);
  await mobile(browser, origin);
  await recovery(browser, origin);
});
