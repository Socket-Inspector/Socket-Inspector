import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testMatch: '*.test.ts',
  outputDir: 'output/test-results',
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 3,
  fullyParallel: false,
  reporter: [['html', { outputFolder: 'output/playwright-report', open: 'never' }]],
  use: {
    trace: 'retain-on-failure',
  },
  timeout: 10000,
  projects: [
    {
      name: 'chromium',
      testDir: 'tests',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'harness',
      testDir: 'harness-tests',
      expect: { timeout: 1000 },
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chromium',
        headless: !process.env.USE_HEADED,
      },
    },
  ],
  maxFailures: 1,
});
