import type { Page } from '@playwright/test';

export class MessageDetailModel {
  public readonly locators;
  
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.locators = this.getStaticLocators();
  }

  public async copyToComposer() {
    await this.page.getByRole('button', { name: 'Copy to Message Composer' }).click();
  }

  private getStaticLocators() {
    return {
      noMessagesCapturedText: this.page.getByText('No messages captured', {
        exact: true,
      }),
      connectionClosedText: this.page.getByText('Connection closed', {
        exact: true,
      }),
      selectMessageText: this.page.getByText('Select a message', {
        exact: true,
      }),
    };
  }
}
