import { expect, test } from './fixtures';

test('popup shows branding and the local-processing statement', async ({
  context,
  extensionId,
}) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('TubeSift');
  await expect(page.getByText('Local processing. No tracking. No account required.')).toBeVisible();
});

test('content script activates on search results only', async ({ context }) => {
  const page = await context.newPage();
  const root = page.locator('html');

  await page.goto('https://www.youtube.com/results?search_query=java+spring+boot');
  await expect(root).toHaveAttribute('data-tubesift-eligible-page', '');

  // SPA navigation away from search results (as YouTube does) must deactivate TubeSift.
  await page.evaluate(() => {
    history.pushState({}, '', '/watch?v=abc');
  });
  await expect(root).not.toHaveAttribute('data-tubesift-eligible-page');

  // SPA navigation back into search results re-activates it.
  await page.evaluate(() => {
    history.pushState({}, '', '/results?search_query=rust');
  });
  await expect(root).toHaveAttribute('data-tubesift-eligible-page', '');
});

test('content script leaves non-search pages untouched on full load', async ({ context }) => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/');
  await page.waitForLoadState('load');
  // Content scripts run at document_idle; give it a generous window before asserting absence.
  await page.waitForTimeout(1000);
  await expect(page.locator('html')).not.toHaveAttribute('data-tubesift-eligible-page');
});
