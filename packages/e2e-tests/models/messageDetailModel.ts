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
    const lines = this.panel.getByRole('code').nth(0).locator('.view-line');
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

  public async selectTab(tab: 'Raw' | 'JSON') {
    await this.panel.getByRole('tab', { name: tab, exact: true }).click();
  }

  public async assertActiveTab(tab: 'Raw' | 'JSON') {
    await expect(this.panel.getByRole('tab', { name: tab, exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  }

  public async assertTabEnabled(tab: 'Raw' | 'JSON') {
    await expect(this.panel.getByRole('tab', { name: tab, exact: true })).toBeEnabled();
  }

  public async assertTabDisabled(tab: 'Raw' | 'JSON') {
    await expect(this.panel.getByRole('tab', { name: tab, exact: true })).toBeDisabled();
  }

  public async tryTypeInPayload(text: string) {
    const editor = this.panel.getByRole('code').nth(0);
    await editor.click();
    await editor.page().keyboard.type(text);
  }

  public async copyToComposer() {
    await this.panel.getByRole('button', { name: 'Copy to Message Composer' }).click();
  }
}
