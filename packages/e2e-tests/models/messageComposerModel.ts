import type { Locator, Page } from '@playwright/test';
import { expect } from '../fixtures';

export class MessageComposerModel {
  public readonly form: Locator;
  public readonly header: Locator;
  public readonly error: Locator;

  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.form = page.getByRole('form', {
      name: 'Compose Custom Message',
    });
    this.header = page.getByRole('heading', {
      name: 'Compose Message',
    });
    this.error = page.locator('#composer-error');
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
    const editor = this.form.getByRole('code').nth(0);
    await editor.click();
    await this.page.keyboard.press('ControlOrMeta+KeyA');
    await this.page.keyboard.type(payload);
  }

  public async assertPayload(expectedPayload: string) {
    const lines = this.form.getByRole('code').nth(0).locator('.view-line');
    await expect
      .poll(async () => {
        const lineTexts = await lines.allTextContents();
        if (lineTexts.length === 0) {
          return null;
        }
        return lineTexts.map((line) => line.replaceAll('\u00a0', ' ')).join('\n');
      })
      .toBe(expectedPayload);
  }

  public async clearPayload() {
    await this.enterPayload('');
  }

  public async submitMessage() {
    await this.page.getByRole('button', { name: 'Send Message' }).click();
  }

  public async assertError(errorText: string) {
    await expect(
      this.error.filter({
        hasText: errorText,
      }),
    ).toBeVisible();
  }

  public async assertNoErrors() {
    await expect(this.error).toHaveText('');
  }
}
