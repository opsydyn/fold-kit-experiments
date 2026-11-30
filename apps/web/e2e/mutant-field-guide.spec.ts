import { expect, test } from '@playwright/test';

test.use({ javaScriptEnabled: false });

const guide = '/mutant-field-guide';

test('shows three distinct specimens and explains the verdicts before browsing', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(guide);
  const intro = page.getByRole('region', { name: 'Meet the mutants' });
  await expect(intro.getByText('caught', { exact: true })).toBeVisible();
  await expect(intro.getByText('survives', { exact: true })).toBeVisible();
  const portraits = intro.locator('svg');
  await expect(portraits).toHaveCount(3);
  const fills = await portraits.evaluateAll((images) =>
    images.map((svg) => svg.querySelector('path[fill]:not([fill="none"])')?.getAttribute('fill')),
  );
  expect(new Set(fills).size).toBe(3);
  await expect(intro.getByText('Leaves the chart waiting forever.')).toBeInViewport();
  await expect(page.getByRole('searchbox')).toBeInViewport();
  await intro.getByRole('link', { name: 'The endless one' }).click();
  await expect(page.getByRole('heading', { name: 'The endless one' })).toBeVisible();
});

test('keyboard users can find a project, page through its shelf and return to the same page', async ({
  page,
}) => {
  await page.goto(guide + '#inventory-title');
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
  const search = page.getByRole('searchbox', { name: 'Find a project' });
  await search.fill('apps/web');
  await search.press('Enter');
  const project = page.getByRole('link', { name: '@opsydyn/web', exact: true });
  await project.focus();
  await page.keyboard.press('Enter');
  const shelf = page.getByRole('navigation', { name: 'Recorded specimens' });
  await expect(shelf.getByRole('link')).toHaveCount(6);
  await page.getByRole('link', { name: 'Next' }).click();
  const first = shelf.getByRole('link').first();
  const title = await first.locator('strong').innerText();
  const portrait = await first.locator('svg').innerHTML();
  await first.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  expect(await page.locator('figure svg').innerHTML()).toBe(portrait);
  expect(
    await page.getByRole('list', { name: 'Recorded test outcomes' }).getByRole('listitem').count(),
  ).toBeLessThanOrEqual(6);
  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: '@opsydyn/web' })
    .click();
  await expect(page).toHaveURL(/apps\/web\?page=2$/);
  await expect(shelf.locator('strong').first()).toHaveText(title);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('project search has a recoverable empty state and includes unmeasured projects', async ({
  page,
}) => {
  await page.goto(guide + '?q=not-a-workspace');
  await expect(page.getByText(/0 projects matching/)).toBeVisible();
  await page.getByRole('link', { name: 'Clear', exact: true }).click();
  await expect(page.locator('.project-name')).toHaveCount(6);
  const search = page.getByRole('searchbox');
  await search.fill('foldkit-viz-py');
  await search.press('Enter');
  await page.getByRole('link', { name: '@opsydyn/foldkit-viz-py', exact: true }).click();
  await expect(page.getByRole('heading', { name: '@opsydyn/foldkit-viz-py' })).toBeVisible();
});

test('a legacy specimen link opens its history and keyboard disclosure directly', async ({
  page,
}) => {
  await page.goto(guide + '/088431c5ccfa86175c2fdbce');
  await expect(page.getByRole('heading', { name: 'The endless one' })).toBeVisible();
  const title = page.getByRole('heading', {
    name: 'Cthulhu, the endless wait',
    includeHidden: true,
  });
  await expect(title).toBeHidden();
  await page.getByText('Inspect the loop', { exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(title).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(title).toBeHidden();
});

test('specimen search preserves the project filter after inspection', async ({ page }) => {
  await page.goto(guide + '/apps/web');
  const search = page.getByRole('searchbox', { name: 'Find a specimen' });
  await search.fill('088431c5');
  await search.press('Enter');
  const shelf = page.getByRole('navigation', { name: 'Recorded specimens' });
  await expect(shelf.getByRole('link')).toHaveCount(1);
  await shelf.getByRole('link').click();
  await expect(page.getByRole('heading', { name: 'The endless one' })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: '@opsydyn/web' })
    .click();
  await expect(search).toHaveValue('088431c5');
});
