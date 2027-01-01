// From apps/web after build. Serve only generated assets over loopback.
// This observes the shipped page without adding preload hints or dispatching synthetic inputs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

import { chromium } from '@playwright/test';

const dir = '.cloudflare/output/v1/workers/default/assets';
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path !== '/charts/' && !/^\/_astro\/[\w.-]+\.(js|css)$/.test(path))
    return res.writeHead(404).end();
  const file = path === '/charts/' ? 'charts/index.html' : path;
  const compressed = gzipSync(readFileSync(join(dir, file)));
  res
    .writeHead(200, {
      'Content-Type': file.endsWith('.js')
        ? 'text/javascript'
        : file.endsWith('.css')
          ? 'text/css'
          : 'text/html',
      'Content-Encoding': 'gzip',
      'Content-Length': compressed.length,
      'Cache-Control': 'public,max-age=3600',
    })
    .end(compressed);
});
const browser = await chromium.launch({ executablePath: process.env.CHROME });
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const url = 'http://127.0.0.1:' + server.address().port + '/charts/';
const selector = '[aria-label^="Monthly figures:"]';
async function trial(mode) {
  const page = await browser.newPage(
    mode === 'tap' ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : {},
  );
  page.setDefaultTimeout(6000);
  const session = await page.context().newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 100,
    downloadThroughput: 625000,
    uploadThroughput: 625000,
  });
  const scripts = [];
  const errors = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'script') scripts.push(new URL(r.url()).pathname);
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  const chart = page.locator(selector);
  const bars = chart.locator('.plot-bar rect');
  assert.equal(await bars.count(), 6);
  await bars.first().scrollIntoViewIfNeeded();
  const early = scripts.length;
  assert(early <= 2, scripts.join(' '));
  await chart.evaluate((el, mode) => {
    const input = mode === 'key' ? 'focus' : mode === 'tap' ? 'pointerdown' : 'pointerover';
    el.addEventListener(input, () => performance.mark('intent'), { once: true });
    const output = el.querySelector('[aria-live]');
    const observer = new MutationObserver(() => {
      if (output.textContent) {
        performance.mark('readout');
        requestAnimationFrame(() => requestAnimationFrame(() => performance.mark('frame')));
        observer.disconnect();
      }
    });
    observer.observe(output, { childList: true, characterData: true, subtree: true });
  }, mode);
  if (mode === 'key') {
    await chart.focus();
    await page.keyboard.press('ArrowRight');
  } else if (mode === 'tap') await bars.first().tap();
  else await bars.first().hover();
  await page.waitForFunction(() => performance.getEntriesByName('frame').length > 0);
  const time = await page.evaluate(() => ({
    readout: Math.round(performance.measure('latency', 'intent', 'readout').duration),
    frame: Math.round(performance.measure('second frame', 'intent', 'frame').duration),
  }));
  assert.equal(await chart.locator('[aria-live]').innerText(), 'Jan: 42');
  assert.equal(await bars.nth(1).evaluate((el) => getComputedStyle(el).opacity), '0.35');
  assert(scripts.length <= 12, scripts.join(' '));
  if (mode === 'key') {
    await page.keyboard.press('ArrowRight');
    await chart.getByText('Feb: 68', { exact: true }).waitFor();
    await page.reload();
    await chart.focus();
    await page.keyboard.press('ArrowRight');
    await chart.getByText('Jan: 42', { exact: true }).waitFor();
  }
  assert.deepEqual(errors, []);
  await page.close();
  return time;
}
async function measure() {
  for (const mode of ['key', 'hover', 'tap']) {
    const samples = [];
    for (let i = 0; i < 5; i++) samples.push(await trial(mode));
    for (const metric of ['readout', 'frame']) {
      const times = samples.map((sample) => sample[metric]);
      console.log(mode, metric, times, 'median', times.toSorted((a, b) => a - b)[2], 'ms');
    }
  }
}
await measure().finally(async () => {
  await browser.close();
  server.close();
});
