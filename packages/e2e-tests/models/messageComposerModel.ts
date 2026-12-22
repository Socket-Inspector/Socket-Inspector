import type { Page } from '@playwright/test';
import { expect } from '../fixtures';

export class MessageComposerModel {
  public readonly locators;
  
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.locators = this.getStaticLocators();
  }

  public async selectDestination(destination: 'Client' | 'Server') {
    await this.page.getByRole('radio', { name: destination }).click();
  }

  public async assertDestination(destination: 'Client' | 'Server') {
    await expect(this.page.getByRole('radio', { name: destination })).toBeChecked();
  }

  public async selectPayloadType(payloadType: 'JSON' | 'Text') {
    await this.page.getByRole('radio', { name: payloadType }).click();
  }

  public async assertPayloadType(payloadType: 'JSON' | 'Text') {
    await expect(this.page.getByRole('radio', { name: payloadType })).toBeChecked();
  }

  public async enterPayload(payload: string) {
    const editor = this.page.getByRole('code').nth(0);
    await editor.click();
    await this.page.keyboard.press('ControlOrMeta+KeyA');
    await this.page.keyboard.type(payload);
  }

  public async assertPayload(expectedPayload: string) {
    const viewLines = this.page.getByRole('code').nth(0).locator('.view-lines');
    await expect(viewLines).toHaveText(expectedPayload);
  }

  public async clearPayload() {
    await this.enterPayload('');
  }

  public async submitMessage() {
    await this.page.getByRole('button', { name: 'Send Message' }).click();
  }

  public async assertError(errorText: string) {
    await expect(
      this.locators.errorLocator.filter({
        hasText: errorText,
      }),
    ).toBeVisible();
  }

  public async assertNoErrors() {
    await expect(this.locators.errorLocator).toHaveText('');
  }

  private getStaticLocators() {
    return {
      header: this.page.getByRole('heading', {
        name: 'Compose Message',
      }),
      errorLocator: this.page.locator('#composer-error'),
    };
  }
}
