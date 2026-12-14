import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';

const SEARCH_URL = 'https://www.youtube.com/results?search_query=fixture';

/** Titles of visible videos in on-screen (visual) order. */
async function visualTitles(page: Page): Promise<string[]> {
  return page.$$eval('ytd-video-renderer', (videos) =>
    videos
      .filter((v) => v.getBoundingClientRect().height > 0)
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .map((v) => v.querySelector('a#video-title')?.getAttribute('title') ?? ''),
  );
}

/**
 * TubeSift's Filters button. Its name gains a count ("1, 1 active") while filters are on, and
 * YouTube's own header also has a "Filters" button, so look only inside the toolbar.
 */
function filtersButton(page: Page): Locator {
  return page.locator('tubesift-toolbar').getByRole('button', { name: /^Filters/ });
}

test('popup shows branding, settings and the local-processing statement', async ({
  context,
  extensionId,
}) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TubeSift');
  await expect(page.getByText('Local processing. No tracking. No account required.')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Enable TubeSift' })).toBeChecked();
  await expect(page.getByLabel('Default sorting')).toHaveValue('original');
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('toolbar appears on search results and sorts the loaded videos', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(SEARCH_URL);
  const toolbar = page.getByRole('region', { name: 'TubeSift sort and filter' });
  await expect(toolbar).toBeVisible();
  await expect(page.locator('tubesift-toolbar')).toHaveCount(1);
  await expect(page.getByText('4 videos loaded so far · Scroll to load more')).toBeVisible();

  const original = await visualTitles(page);
  expect(original).toEqual([
    'Fixture video A',
    'Fixture video B',
    'Fixture video C',
    'Fixture video D',
  ]);

  await toolbar.getByLabel('Sort by').selectOption('views-desc');
  await expect
    .poll(() => visualTitles(page))
    .toEqual(['Fixture video B', 'Fixture video D', 'Fixture video A', 'Fixture video C']);

  // The sponsored slot keeps its place above every video.
  const adTop = await page
    .locator('ytd-ad-slot-renderer')
    .evaluate((e) => e.getBoundingClientRect().top);
  const firstVideoTop = await page
    .locator('ytd-video-renderer')
    .first()
    .evaluate((e) => e.getBoundingClientRect().top);
  expect(adTop).toBeLessThan(firstVideoTop);

  await toolbar.getByRole('switch', { name: 'Hide Shorts' }).check();
  await expect(page.locator('grid-shelf-view-model')).toBeHidden();

  await toolbar.getByRole('button', { name: 'Reset' }).click();
  await expect.poll(() => visualTitles(page)).toEqual(original);
  await expect(page.locator('grid-shelf-view-model')).toBeVisible();
});

test('filters are keyboard-operable with inline validation', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(SEARCH_URL);
  const filters = filtersButton(page);
  await filters.focus();
  await page.keyboard.press('Enter');
  const minViews = page.getByLabel('Minimum views');
  await minViews.fill('1M');
  await page.getByLabel('Maximum views').fill('5K');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Maximum views must be at least the minimum.')).toBeVisible();

  await page.getByLabel('Maximum views').fill('');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(
    page.getByText('Showing 1 of 4 videos loaded so far · Scroll to load more'),
  ).toBeVisible();
  await expect(filters).toBeFocused();
  await expect(page.getByRole('list', { name: 'Active filters' })).toContainText(
    'At least 1M views',
  );
});

test('the toolbar has no detectable accessibility violations', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(SEARCH_URL);
  await expect(page.locator('tubesift-toolbar')).toHaveCount(1);
  await filtersButton(page).click();
  const results = await new AxeBuilder({ page }).include('tubesift-toolbar').analyze();
  expect(results.violations).toEqual([]);
});

test('SPA navigation away removes the toolbar and restores the page', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(SEARCH_URL);
  await page.getByLabel('Sort by').selectOption('views-asc');
  await page.evaluate(() => {
    document.dispatchEvent(new CustomEvent('yt-navigate-start'));
    history.pushState({}, '', '/watch?v=abc');
  });
  await expect(page.locator('tubesift-toolbar')).toHaveCount(0);
  await expect(page.locator('[data-tubesift-active], [data-tubesift-hidden]')).toHaveCount(0);
  expect(await page.locator('ytd-video-renderer[style*="order"]').count()).toBe(0);
});

test('content script leaves non-search pages untouched on full load', async ({ context }) => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/');
  await page.waitForLoadState('load');
  // Content scripts run at document_idle; give it a generous window before asserting absence.
  await page.waitForTimeout(1000);
  await expect(page.locator('tubesift-toolbar')).toHaveCount(0);
  await expect(page.locator('#tubesift-results-style')).toHaveCount(0);
});
