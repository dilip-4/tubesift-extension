import { test as base, chromium, type BrowserContext } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { E2E_EXTENSION_ID } from './extension-key';

const EXTENSION_PATH = resolve(import.meta.dirname, '../../.output-e2e/chrome-mv3');
const FIXTURE_DIR = resolve(import.meta.dirname, '../fixtures/pages');

/** Serves a local fixture for every www.youtube.com request; nothing reaches the network. */
async function routeYouTubeToFixtures(context: BrowserContext): Promise<void> {
  await context.route('https://www.youtube.com/**', async (route) => {
    const url = new URL(route.request().url());
    const file = url.pathname === '/results' ? 'search-results.html' : 'non-search.html';
    await route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: readFileSync(join(FIXTURE_DIR, file), 'utf8'),
    });
  });
  // Fail loudly if anything else would leave the machine.
  await context.route(/^https?:\/\/(?!www\.youtube\.com\/)/, (route) => route.abort());
}

export const test = base.extend<{ context: BrowserContext; extensionId: string }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright fixture signature requires destructuring.
  context: async ({}, use) => {
    const userDataDir = mkdtempSync(join(tmpdir(), 'tubesift-e2e-'));
    const context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
    });
    await routeYouTubeToFixtures(context);
    await use(context);
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  },
  // eslint-disable-next-line no-empty-pattern -- Playwright fixture signature requires destructuring.
  extensionId: async ({}, use) => {
    await use(E2E_EXTENSION_ID);
  },
});

export const expect = test.expect;
