import { defineConfig } from '@playwright/test';

/**
 * Deterministic browser tests. They load the unpacked e2e build (`npm run build:e2e`) into
 * Playwright's bundled Chromium. Requests to www.youtube.com are fulfilled from local fixtures
 * by `context.route`, so CI never contacts YouTube. Live YouTube checks are manual and are
 * recorded separately (docs/LIVE_ACCEPTANCE.md).
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    trace: 'retain-on-failure',
  },
});
