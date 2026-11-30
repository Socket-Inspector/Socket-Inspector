import { defineConfig, devices } from '@playwright/test';
import type { HarnessOptions } from './tests/harness';

export default defineConfig<HarnessOptions>({
  testDir: 'tests',
  testMatch: '*.test.ts',
  outputDir: 'output/test-results',
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['html', { outputFolder: 'output/playwright-report', open: 'never' }], ['list']],
  use: {
    trace: 'retain-on-failure',
    // Chrome only exposes `SharedArrayBuffer` to cross-origin-isolated pages. This flag
    // exposes it on the plain test page too, for the `send()` parity tests.
    launchOptions: { args: ['--enable-features=SharedArrayBuffer'] },
  },
  timeout: 10000,
  projects: [
    {
      name: 'chromium',
      // `mise run setup` doesn't install the headless shell.
      use: { ...devices['Desktop Chrome'], channel: 'chromium' },
    },
    {
      // Baseline: the parity tests against an unpatched, native `WebSocket`.
      name: 'chromium-native',
      testMatch: 'nativeParity*.test.ts',
      use: { ...devices['Desktop Chrome'], channel: 'chromium', patched: false },
    },
  ],
});
