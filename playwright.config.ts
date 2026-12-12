import { defineConfig, devices } from '@playwright/test';

import { E2E_API_URL, E2E_WEB_URL } from './e2e/env.js';

/**
 * Browser suite for the real Angular app, Express API and PostgreSQL.
 *
 * One worker, no retries. The sign-in limiter is per address, and the app
 * mutates shared workspace data, so parallel workers would make failures depend
 * on scheduling. A flaky test is a defect to fix, not a test to retry.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: E2E_WEB_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      // The script sets the E2E environment itself, so a direct run cannot fall
      // back to the development database or port.
      command: 'npm run dev:e2e -w backend',
      url: `${E2E_API_URL}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: 'npm run e2e -w frontend',
      url: E2E_WEB_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
