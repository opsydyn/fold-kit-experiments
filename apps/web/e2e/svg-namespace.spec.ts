import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Effect UI chooses an element's namespace from its tag name, and `title`, `desc` and
 * `a` are HTML names too. This repository patches the renderer to ask the receiving node,
 * so one made inside an `svg` is an SVG element. An HTML `title` inside a chart is not
 * its accessible name, and an HTML `desc` is not its description.
 *
 * These run in Chromium, Firefox and WebKit, against /comparison: its charts are drawn on
 * the server, hydrated, added from a button and redrawn from the keyboard.
 */
const SVG = 'http://www.w3.org/2000/svg';

declare global {
  interface Window {
    removedChartNodes?: string[];
  }
}

/** Elements under an `svg` in another namespace, outside any `foreignObject`. */
const strays = (page: Page) =>
  page
    .locator('.comparison-panel svg')
    .evaluateAll(
      (charts, svg) =>
        charts.flatMap((chart) =>
          [...chart.querySelectorAll('*')]
            .filter((element) => element.namespaceURI !== svg && !element.closest('foreignObject'))
            .map((element) => `${element.localName} in ${element.namespaceURI}`),
        ),
      SVG,
    );

async function open(page: Page) {
  // Count chart nodes removed while the island hydrates: a retained node is never removed.
  await page.addInitScript(() => {
    const removed: string[] = [];
    window.removedChartNodes = removed;
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.removedNodes)
          if (
            node instanceof Element &&
            (node.closest('svg') ?? record.target instanceof SVGElement)
          )
            removed.push(node.localName);
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto('/comparison');
  const island = page.locator('astro-island').filter({ has: page.locator('.comparison') });
  await expect(island.locator('[data-effect-ui-root]')).toHaveCount(1);
  await expect(island).not.toHaveAttribute('ssr');
  await expect(page.locator('#comparison-add-scatter')).toBeEnabled();
}

const chartOf = (page: Page, name: string) =>
  page.getByRole('application', { name: new RegExp(`^${name}:`) });

test('server-drawn charts keep their nodes and their namespace through hydration', async ({
  page,
}) => {
  await open(page);
  await expect(page.locator('.comparison-panel')).toHaveCount(2);
  expect(await page.evaluate(() => window.removedChartNodes)).toEqual([]);
  expect(await strays(page)).toEqual([]);
  for (const part of ['title', 'desc'])
    await expect(chartOf(page, 'Scatter 1').locator(`svg ${part}`).first()).toHaveJSProperty(
      'namespaceURI',
      SVG,
    );
});

test('a chart added after hydration has an SVG title and description', async ({ page }) => {
  await open(page);
  await page.locator('#comparison-add-scatter').click();
  await expect(page.locator('.comparison-panel')).toHaveCount(3);
  const added = chartOf(page, 'Scatter 3');
  for (const part of ['title', 'desc']) {
    await expect(added.locator(`svg ${part}`).first()).toHaveJSProperty('namespaceURI', SVG);
    await expect(added.locator(`svg ${part}`).first()).not.toBeEmpty();
  }
  expect(await strays(page)).toEqual([]);
});

test('a chart redrawn from the keyboard stays in the SVG namespace', async ({ page }) => {
  await open(page);
  const count = page.locator('.comparison-toolbar [aria-live="polite"]');
  await chartOf(page, 'Histogram 2').focus();
  await page.keyboard.press('ArrowRight');
  await expect(count).not.toHaveText('0 matching points');
  expect(await strays(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(count).toHaveText('0 matching points');
  expect(await strays(page)).toEqual([]);
});
