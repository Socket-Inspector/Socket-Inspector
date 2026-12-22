import type { Locator, Page } from '@playwright/test';
import { expect } from '../fixtures';

export class CloseSocketModel {
  public readonly header: Locator;
  public readonly closeCodeSelect: Locator;
  public readonly reasonInput: Locator;
  public readonly submitButton: Locator;

  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    const popup = page.getByRole('dialog', { name: 'Close Connection' });
    this.header = popup.getByRole('heading', { name: 'Close Connection' });
    this.closeCodeSelect = popup.getByRole('combobox');
    this.reasonInput = popup.getByRole('textbox', { name: 'Close Reason' });
    this.submitButton = popup.getByRole('button', { name: 'Close Connection', exact: true });
  }

  public async selectCloseCode(code: string) {
    await this.closeCodeSelect.click();
    await this.page.getByRole('option', { name: code }).click();
    await expect(this.closeCodeSelect).toContainText(code);
  }

  public async enterCloseReason(reason: string) {
    await this.reasonInput.fill(reason);
  }
}
