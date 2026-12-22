import type { Locator, Page } from '@playwright/test';

export class MessageDetailModel {
  public readonly noMessagesCapturedText: Locator;
  public readonly connectionClosedText: Locator;
  public readonly selectMessageText: Locator;

  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.noMessagesCapturedText = page.getByText('No messages captured', {
      exact: true,
    });
    this.connectionClosedText = page.getByText('Connection closed', {
      exact: true,
    });
    this.selectMessageText = page.getByText('Select a message', {
      exact: true,
    });
  }

  public async copyToComposer() {
    await this.page.getByRole('button', { name: 'Copy to Message Composer' }).click();
  }
}
