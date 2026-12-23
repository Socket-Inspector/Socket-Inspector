import { test as base, chromium, type BrowserContext } from '@playwright/test';
import path from 'path';
import { harnessFixture, type Harness } from './harness/harnessFixture';
import { DevtoolsModel } from './models/devtoolsModel';

const pathToExtension = path.resolve('../extension/.mock_output/chrome-mv3');

export const test = base.extend<{
  context: BrowserContext;
  extensionId: string;
  devtoolsPanelUrl: string;
  extension: DevtoolsModel;
  harness: Harness;
}>({
  // oxlint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      // headless by default. USE_HEADED must be provided for headed
      headless: !process.env.USE_HEADED,
      args: [
        `--disable-extensions-except=${pathToExtension}`,
        `--load-extension=${pathToExtension}`,
      ],
    });
    await use(context);
    await context.close();
  },
  extensionId: async ({ context }, use) => {
    let background: { url(): string };
    [background] = context.serviceWorkers();
    if (!background) {
      background = await context.waitForEvent('serviceworker');
    }
    const extensionId = background.url().split('/')[2];
    await use(extensionId);
  },
  devtoolsPanelUrl: async ({ extensionId }, use) => {
    const url = `chrome-extension://${extensionId}/devtools-panel.html`;
    await use(url);
  },
  extension: async ({ page, devtoolsPanelUrl }, use) => {
    const extension = new DevtoolsModel(page, devtoolsPanelUrl);
    await extension.open();
    await use(extension);
  },
  harness: harnessFixture,
});

export const expect = test.expect;

export const harnessTest = base.extend<{
  harness: Harness;
}>({
  harness: harnessFixture,
});

export const harnessExpect = harnessTest.expect;
