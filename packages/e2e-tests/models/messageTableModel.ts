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
  public readonly table: Locator;
  public readonly selectedRows: Locator;

  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.table = page.getByTestId('message-table');
    this.selectedRows = this.table.locator('tbody tr[aria-selected="true"]');
  }

  public async clearMessages() {
    await this.page
      .getByRole('button', {
        name: 'Clear messages from table',
      })
      .click();
  }

  public async pauseCapture() {
    await this.page.getByRole('button', { name: 'Block non-custom messages' }).click();
    await expect(
      this.page.getByRole('button', { name: 'Allow non-custom messages' }),
    ).toBeVisible();
  }

  public async resumeCapture() {
    await this.page.getByRole('button', { name: 'Allow non-custom messages' }).click();
    await expect(
      this.page.getByRole('button', { name: 'Block non-custom messages' }),
    ).toBeVisible();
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
    return this.table.getByRole('row').filter({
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
    const rowLocators = this.table.locator('tbody tr:not([aria-hidden="true"])');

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
}
