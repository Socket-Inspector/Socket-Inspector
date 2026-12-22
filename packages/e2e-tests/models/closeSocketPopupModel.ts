import type { Page } from '@playwright/test';
import { expect } from '../fixtures';

export class CloseSocketPopupModel {
  public readonly locators;
  
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.locators = this.getStaticLocators();
  }

  public async selectCloseCode(code: string) {
    await this.locators.closeCodeSelect.click();
    await this.page.getByRole('option', { name: code }).click();
    await expect(this.locators.closeCodeSelect).toContainText(code);
  }

  public async enterCloseReason(reason: string) {
    await this.locators.reasonInput.fill(reason);
  }

  private getStaticLocators() {
    const popup = this.page.getByRole('dialog', { name: 'Close Connection' });
    return {
      header: popup.getByRole('heading', { name: 'Close Connection' }),
      closeCodeSelect: popup.getByRole('combobox'),
      reasonInput: popup.getByRole('textbox', { name: 'Close Reason' }),
      submitButton: popup.getByRole('button', { name: 'Close Connection', exact: true }),
    };
  }
}
