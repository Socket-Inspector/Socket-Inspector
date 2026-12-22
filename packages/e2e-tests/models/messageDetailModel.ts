import type { Locator, Page } from '@playwright/test';
import { expect } from '../fixtures';

export class MessageDetailModel {
  public readonly panel: Locator;
  public readonly noMessagesCapturedText: Locator;
  public readonly connectionClosedText: Locator;
  public readonly selectMessageText: Locator;

  constructor(page: Page) {
    this.panel = page.getByRole('complementary', {
      name: 'Selected Message Details',
    });
    this.noMessagesCapturedText = this.panel.getByText('No messages captured', {
      exact: true,
    });
    this.connectionClosedText = this.panel.getByText('Connection closed', {
      exact: true,
    });
    this.selectMessageText = this.panel.getByText('Select a message', {
      exact: true,
    });
  }

  public async assertPayload(expectedPayload: string) {
    await expect(this.panel.locator('pre')).toHaveText(expectedPayload);
  }

  public async copyToComposer() {
    await this.panel.getByRole('button', { name: 'Copy to Message Composer' }).click();
  }
}
