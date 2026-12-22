import type { Locator, Page } from '@playwright/test';
import { expect } from '../fixtures';

export type TableMessage = {
  type: 'message';
  direction: 'outgoing' | 'incoming';
  text: string;
};

export type TableCloseRow = {
  type: 'close';
  text: string;
};

export type TableRowQuery = TableMessage | TableCloseRow;

export class MessageTableModel {
  public readonly locators;
  
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.locators = this.getStaticLocators();
  }

  public async clearMessages() {
    await this.page
      .getByRole('button', {
        name: 'Clear messages from table',
      })
      .click();
  }

  public async togglePauseCapture() {
    const button = this.page.getByRole('button', {
      name: /Allow non-custom messages|Block non-custom messages/,
    });
    const isPaused = (await button.getAttribute('aria-label')) === 'Allow non-custom messages';
    await button.click();
    const expectedLabel = isPaused ? 'Block non-custom messages' : 'Allow non-custom messages';
    await expect(button).toHaveAttribute('aria-label', expectedLabel);
  }

  public async selectDirectionFilter(filterOption: 'All' | 'Sent' | 'Received') {
    await this.page.getByRole('combobox', { name: 'Filter messages' }).click();
    await this.page.waitForTimeout(50);
    await this.page.getByRole('option', { name: filterOption }).click({ force: true });
  }

  public async enterSearchText(text: string) {
    await this.page.getByRole('searchbox', { name: 'Search Messages' }).click();
    await this.page.getByRole('searchbox', { name: 'Search Messages' }).fill(text);
  }

  public async clearSearchText() {
    await this.enterSearchText('');
  }

  public locateMessage({ text, direction }: TableMessage): Locator {
    return this.locators.tableLocator.getByRole('row').filter({
      hasText: text,
      has: this.page.getByRole('img', { name: direction }),
    });
  }

  public async selectMessage(query: TableMessage) {
    await this.locateMessage(query).click();
  }

  public async copyMessageToComposer(query: TableMessage) {
    await this.locateMessage(query).click({ button: 'right' });
    await this.page.getByRole('menuitem', { name: 'Copy to Message Composer' }).click();
  }

  /** Asserts the table shows exactly `queries`, in order. */
  public async assertMessages(queries: Array<TableRowQuery>) {
    const rowLocators = this.locators.tableLocator.locator('tbody tr:not([aria-hidden="true"])');

    await expect(rowLocators).toHaveCount(queries.length);

    for (let i = 0; i < queries.length; i++) {
      const query = queries[i];
      const rowLocator = rowLocators.nth(i);

      if (query.type === 'close') {
        await expect(rowLocator).toHaveAttribute('data-testid', 'message-table-close-row');
        await expect(rowLocator.getByRole('gridcell').nth(0)).toHaveText(query.text);
      } else {
        const directionLocator = rowLocator.getByRole('img', {
          name: query.direction,
        });
        await expect(rowLocator).toContainText(query.text);
        await expect(directionLocator).toBeVisible();
      }

      // Table time format, e.g. 23:26:45.265
      const TABLE_TIME_REGEX = /\d{2}:\d{2}:\d{2}\.\d{3}/;
      await expect(rowLocator.getByRole('gridcell').nth(1)).toHaveText(TABLE_TIME_REGEX);
    }
  }

  private getStaticLocators() {
    const table = this.page.getByTestId('message-table');
    return {
      tableLocator: table,
      selectedRowsLocator: table.locator('tbody tr[aria-selected="true"]'),
    };
  }
}
