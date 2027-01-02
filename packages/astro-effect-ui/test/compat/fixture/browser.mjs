// Runs inside the packed consumer after astro build.
import assert from 'node:assert/strict';

import { dev, preview } from 'astro';
import { chromium, firefox, webkit } from 'playwright';

async function checkHeadings(page) {
  for (const name of ['Empty hydrated', 'Empty static']) {
    await page.getByRole('heading', { name, exact: true }).waitFor();
  }
}

async function checkOuterReset(page) {
  await page.goto('/form/');
  await page.locator('form astro-island:not([ssr])').waitFor({ state: 'attached' });
  const field = page.getByRole('textbox', { name: 'Name' });
  for (const name of ['Ada', 'Grace']) {
    await field.fill(name);
    await page.getByText(name, { exact: true }).waitFor();
    // A click can blur the input and mask a missed reset. Keep focus in the field.
    await field.evaluate(async (input, composing) => {
      if (composing) {
        input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
        input.value = 'unfinished';
      }
      input.form.reset();
      await new Promise(requestAnimationFrame);
    }, name === 'Grace');
    assert.equal(await field.inputValue(), name);
    assert.equal(await page.locator('form span').textContent(), name);
  }
}

async function checkNavigation(page) {
  await page.addInitScript(() => {
    window.counts = { acquired: 0, released: 0 };
    window.addEventListener('counter-acquired', () => window.counts.acquired++);
    window.addEventListener('counter-released', () => window.counts.released++);
  });
  await page.goto('/navigation/A/');
  await page.waitForFunction(() => window.counts.acquired === 3);
  for (const id of ['live', 'fixed', 'reset']) {
    const section = page.locator('#' + id);
    await section.getByRole('button', { name: 'A 0' }).click();
    await section.getByRole('button', { name: 'A 1' }).waitFor();
  }
  const slot = await page.locator('#live span').elementHandle();
  await page.getByText('Next', { exact: true }).click();
  await page.locator('#live').getByRole('button', { name: 'B 1' }).waitFor();
  await page.locator('#fixed').getByRole('button', { name: 'A 1' }).waitFor();
  await page.locator('#reset').getByRole('button', { name: 'B 0' }).waitFor();
  assert.equal(await slot.evaluate((node) => node.isConnected), true);
  assert.deepEqual(await page.evaluate(() => window.counts), { acquired: 3, released: 0 });
  await page.getByText('Leave', { exact: true }).click();
  await page.waitForFunction(() => window.counts.released === 3);
  assert.deepEqual(await page.evaluate(() => window.counts), { acquired: 3, released: 3 });
}

// Each checkbox by its label: whether it is checked, and whether the label targets it.
const readFields = (page) =>
  page.locator('label').evaluateAll((labels) =>
    Object.fromEntries(
      labels.map((label) => {
        const input = label.parentElement.querySelector('input');
        return [label.textContent, { checked: input.checked, own: label.control === input }];
      }),
    ),
  );

// A kept island brings its ids to a page that numbers its own islands from the start.
async function checkRepeatedIds(page) {
  await page.goto('/repeated/');
  await page.locator('astro-island:not([ssr])').waitFor({ state: 'attached' });
  const saved = await page.getByRole('checkbox').elementHandle();
  await page.getByText('Saved', { exact: true }).click();
  await page.getByText('Next', { exact: true }).click();
  await page.getByText('Browser', { exact: true }).waitFor();
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

  assert.equal(await saved.evaluate((node) => node.isConnected), true);
  const expected = {
    New: { checked: false, own: true },
    Static: { checked: false, own: true },
    Saved: { checked: true, own: true },
    Browser: { checked: false, own: true },
  };
  assert.deepEqual(await readFields(page), expected);
  for (const label of ['Saved', 'New', 'Static', 'Browser']) {
    await page.getByText(label, { exact: true }).click();
    expected[label].checked = !expected[label].checked;
    assert.deepEqual(await readFields(page), expected, `The ${label} label.`);
  }
}

async function checkBuild(browser, baseURL) {
  const staticPage = await browser.newPage({ baseURL, javaScriptEnabled: false });
  staticPage.setDefaultTimeout(5_000);
  await staticPage.goto('/slots/');
  await checkHeadings(staticPage);
  await staticPage.goto('/activation/');
  for (const name of ['Root restored', 'Slot restored']) {
    assert.equal(await staticPage.getByText(name, { exact: true }).isVisible(), false);
  }

  const page = await browser.newPage({ baseURL });
  page.setDefaultTimeout(5_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/activation/');

  // Neither deferred root has a visible target to wake it.
  await page.getByText('Root restored', { exact: true }).waitFor();
  await page.getByText('Slot restored', { exact: true }).waitFor();
  assert.equal(await page.locator('#interaction astro-island[ssr]').count(), 2);

  for (const id of ['interaction', 'load']) {
    const card = page.locator(`#${id}`);
    const button = card.getByRole('button');
    assert.equal(await button.innerText(), 'Count: 3');
    await button.click();
    await card.getByRole('button', { name: 'Count: 4', exact: true }).waitFor();
    assert.equal(await card.locator('astro-island[ssr]').count(), 0);
    await button.click();
    await card.getByRole('button', { name: 'Count: 5', exact: true }).waitFor();
  }

  await page.goto('/slots/');
  await page.locator('astro-island[ssr]').first().waitFor({ state: 'detached' });
  await checkHeadings(page);
  await checkOuterReset(page);
  await checkNavigation(page);
  await checkRepeatedIds(page);
  // A corrupt state payload fails after the user has started composing.
  await page.goto('/recovery/');
  const field = page.getByLabel('Name');
  await field.evaluate((input) => {
    document.addEventListener('astro:hydration-error', (event) => event.preventDefault());
    document.querySelector('[data-effect-ui-state]').textContent = '{';
    input.value = 'unfinished';
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    input.focus();
  });
  await page.locator('[data-effect-ui-failed]').waitFor({ state: 'attached' });
  assert.equal(await field.inputValue(), 'unfinished');
  await field.evaluate((input) => input.form.reset());
  assert.equal(await field.inputValue(), 'Initial');
  assert.deepEqual(errors, []);
}

async function checkDev(browser, baseURL) {
  const page = await browser.newPage({ baseURL });
  page.setDefaultTimeout(10_000);
  const documents = [];
  page.on('request', (request) => {
    if (request.isNavigationRequest()) documents.push(request.url());
  });
  await page.goto('/dev/');
  // The Card imports the standalone adapter and its child imports the forwarder.
  await page.getByRole('button', { name: 'Count: 3' }).click();
  await page.getByRole('button', { name: 'Count: 4' }).waitFor();
  // Vite can finish discovery just after the counter responds.
  await page.waitForLoadState('networkidle');
  assert.deepEqual(documents, [`${baseURL}/dev/`], 'Vite reloaded on the first interaction.');
  assert.equal(await page.getByRole('button').innerText(), 'Count: 4');
  await checkOuterReset(page);
}

async function run(port, check) {
  for (const name of process.env.ASTRO_COMPAT_BROWSER.split(',')) {
    const engine = { chromium, firefox, webkit }[name];
    assert.ok(engine, `Unknown Playwright browser ${name}.`);
    const browser = await engine.launch();
    await check(browser, `http://127.0.0.1:${port}`).finally(() => browser.close());
    console.log(`${name} passed ${check.name}.`);
  }
}

const server = { host: '127.0.0.1', port: 0 };
const built = await preview({ server });
// Astro 5 returns the requested port (0) instead of the bound port.
await run(built.port || built.server.address().port, checkBuild).finally(() => built.stop());

// Preview sets production mode. Give dev a separate, cold optimizer cache.
process.env.NODE_ENV = 'development';
const development = await dev({
  server,
  devToolbar: { enabled: false },
  vite: { cacheDir: 'node_modules/.vite-cold' },
});
await run(development.address.port, checkDev).finally(() => development.stop());
