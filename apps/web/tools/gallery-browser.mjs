// Default to built assets on loopback. GALLERY_LIVE=1 probes the deployed gallery.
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
const live = process.env.GALLERY_LIVE === '1';
if (!live) await new Promise((done) => server.listen(0, '127.0.0.1', done));
const url = live
  ? 'https://opsydyn-web.opsydyn.workers.dev/charts/'
  : 'http://127.0.0.1:' + server.address().port + '/charts/';
const selector = '[aria-label^="Monthly figures:"]';
// GALLERY_INPUT=hover GALLERY_TRIALS=25 selects a cold series. GALLERY_TRACE=1
// enables the Chromium timeline and JSON per trial. Trace overhead can change timing.
const trace = process.env.GALLERY_TRACE === '1';
const cpuRate = Number(process.env.GALLERY_CPU_RATE ?? 1);
assert(Number.isFinite(cpuRate) && cpuRate >= 1);
const repeats = Number(process.env.GALLERY_TRIALS ?? 5);
assert(Number.isSafeInteger(repeats) && repeats > 0);
// Test immediate input separately from a controlled pause after scrolling.
// Save-Data is also the cold, interaction-only comparison on the same build.
const lead = Number(process.env.GALLERY_LEAD_MS ?? 0);
assert(Number.isSafeInteger(lead) && lead >= 0);
const saveData = process.env.GALLERY_SAVE_DATA === '1';
const modes = process.env.GALLERY_INPUT ? [process.env.GALLERY_INPUT] : ['key', 'hover', 'tap'];
async function trial(mode) {
  assert(['key', 'hover', 'tap'].includes(mode));
  const page = await browser.newPage(
    mode === 'tap' ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : {},
  );
  page.setDefaultTimeout(6000);
  const session = await page.context().newCDPSession(page);
  if (cpuRate > 1) await session.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
  await session.send('Network.enable');
  if (process.env.GALLERY_NATIVE !== '1')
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
  if (saveData)
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'connection', { value: { saveData: true } }),
    );
  await page.goto(url);
  const chart = page.locator(selector);
  const bars = chart.locator('.plot-bar rect');
  assert.equal(await bars.count(), 6);
  await bars.first().scrollIntoViewIfNeeded();
  if (lead) await page.waitForTimeout(lead);
  const early = scripts.length;
  const hints = await page
    .locator('link[rel="modulepreload"]')
    .evaluateAll((links) => links.map((link) => new URL(link.href).pathname));
  if (saveData) assert.equal(hints.length, 0);
  assert(scripts.filter((file) => !hints.includes(file)).length <= 2, scripts.join(' '));
  assert(
    await chart.evaluate((el) => el.closest('astro-island').hasAttribute('ssr')),
    'Preload must not hydrate',
  );

  const records = [];
  if (trace) {
    session.on('Tracing.dataCollected', ({ value }) => records.push(...value));
    await session.send('Tracing.start', {
      categories: 'devtools.timeline,blink.user_timing,cc,benchmark',
      transferMode: 'ReportEvents',
    });
  }
  await chart.evaluate((el, mode) => {
    const input = mode === 'key' ? 'focus' : mode === 'tap' ? 'pointerdown' : 'pointerover';
    el.addEventListener(input, () => performance.mark('intent'), { once: true });
    el.closest('astro-island').addEventListener(
      'astro:hydrate',
      () => performance.mark('adopted'),
      { once: true },
    );
    const output = el.querySelector('[aria-live]');
    const observer = new MutationObserver(() => {
      if (output.textContent) {
        performance.mark('readout');
        requestAnimationFrame((tick) => {
          performance.mark('first', { detail: tick });
          requestAnimationFrame((nextTick) => performance.mark('frame', { detail: nextTick }));
        });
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
  // Collect diagnostics after the measured frames. Buffered entries include long
  // tasks and rendering work that predate observer registration.
  const time = await page.evaluate(async () => {
    const at = (name) => performance.getEntriesByName(name)[0]?.startTime;
    const start = at('intent');
    const end = at('frame');
    const relative = (t) => Math.round(t - start);
    const overlap = (entry) => entry.startTime < end && entry.startTime + entry.duration > start;
    const events = [];
    for (const type of ['longtask', 'long-animation-frame']) {
      if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
      const observer = new PerformanceObserver((list) => events.push(...list.getEntries()));
      observer.observe({ type, buffered: true });
      await new Promise((resolve) => setTimeout(resolve, 0));
      events.push(...observer.takeRecords());
      observer.disconnect();
    }
    const resources = performance
      .getEntriesByType('resource')
      .filter((entry) => entry.name.endsWith('.js') && overlap(entry));
    return {
      scripts: performance
        .getEntriesByType('resource')
        .filter((r) => r.name.endsWith('.js'))
        .map((r) => ({
          file: new URL(r.name).pathname.split('/').pop(),
          start: relative(r.startTime),
          headers: relative(r.responseStart),
          end: relative(r.responseEnd),
          bytes: r.encodedBodySize,
          protocol: r.nextHopProtocol,
        })),
      networkEnd: resources.length
        ? relative(Math.max(...resources.map((entry) => entry.responseEnd)))
        : null,
      adopted: at('adopted') === undefined ? null : relative(at('adopted')),
      readout: relative(at('readout')),
      first: relative(at('first')),
      frame: relative(end),
      frameInterval: Math.round(
        performance.getEntriesByName('frame')[0].detail -
          performance.getEntriesByName('first')[0].detail,
      ),
      visible: document.visibilityState,
      events: events.filter(overlap).map((entry) => ({
        type: entry.entryType,
        start: relative(entry.startTime),
        ms: Math.round(entry.duration),
        blocking: entry.blockingDuration,
        render: entry.renderStart ? relative(entry.renderStart) : undefined,
        scripts: entry.scripts?.map((script) => [
          script.invoker,
          Math.round(script.duration),
          (script.sourceURL ?? '').split('/').pop(),
        ]),
      })),
    };
  });
  if (trace) {
    const done = new Promise((resolve) => session.once('Tracing.tracingComplete', resolve));
    await session.send('Tracing.end');
    await done;
    // User Timing and timeline records share the trace clock. Paint events
    // describe work in this interval, not presentation of a particular pixel.
    const intent = records.find(
      (r) => r.name === 'intent' && r.cat.includes('blink.user_timing'),
    )?.ts;
    const end = records.find((r) => r.name === 'frame' && r.cat.includes('blink.user_timing'))?.ts;
    assert(intent && end, 'Missing trace marks');
    const types = new Set([
      'readout',
      'first',
      'frame',
      'Paint',
      'DrawFrame',
      'Layout',
      'UpdateLayoutTree',
      'Commit',
    ]);
    time.timeline = records
      .filter(
        (r) =>
          r.ts >= intent + time.readout * 1000 - 1000 &&
          r.ts <= end + 5000 &&
          (types.has(r.name) || r.dur > 50000),
      )
      .sort((a, b) => a.ts - b.ts)
      .map((r) => [r.name, Math.round((r.ts - intent) / 1000), Math.round((r.dur ?? 0) / 1000)]);
  }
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
  return { ...time, early, lead, saveData };
}
async function measure() {
  for (const mode of modes) {
    const samples = [];
    for (let i = 0; i < repeats; i++) {
      const sample = await trial(mode);
      samples.push(sample);
      if (trace || process.env.GALLERY_SAMPLES === '1' || sample.frame > 400)
        console.log(JSON.stringify({ mode, cpuRate, trial: i + 1, ...sample }));
    }
    for (const metric of ['readout', 'frame']) {
      const times = samples.map((sample) => sample[metric]);
      const ordered = times.toSorted((a, b) => a - b);
      const mid = Math.floor(ordered.length / 2);
      const median = ordered.length % 2 ? ordered[mid] : (ordered[mid - 1] + ordered[mid]) / 2;
      console.log(
        mode,
        metric,
        'n',
        ordered.length,
        'median',
        median,
        'p95',
        ordered[Math.ceil(ordered.length * 0.95) - 1],
        'max',
        ordered.at(-1),
        'ms',
      );
    }
  }
}
await measure().finally(async () => {
  await browser.close();
  if (!live) server.close();
});
