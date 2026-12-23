import type { Locator, Page } from '@playwright/test';
import { expect } from '../fixtures';

export type SidebarSocket = {
  url: string;
  status: 'Connecting' | 'Connected' | 'Disconnected';
};

export class SidebarModel {
  public readonly header: Locator;
  public readonly nav: Locator;
  public readonly noWebsocketsText: Locator;
  public readonly selectWebsocketText: Locator;
  public readonly closeConnectionTooltip: Locator;

  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.header = page.getByText('WebSocket Connections', {
      exact: true,
    });
    this.nav = page.getByRole('navigation', {
      name: 'WebSocket Connections',
    });
    this.noWebsocketsText = page.getByText('Currently recording WebSocket activity', {
      exact: true,
    });
    this.selectWebsocketText = page.getByText('Select a WebSocket', {
      exact: true,
    });
    this.closeConnectionTooltip = page.getByRole('tooltip', {
      name: 'Close Connection',
      exact: true,
    });
  }

  public locateSocketLink(socket: SidebarSocket, index: number = 0): Locator {
    return this.nav
      .getByRole('button', {
        name: socket.url,
      })
      .filter({
        has: this.page.getByRole('img', { name: socket.status, exact: true }),
      })
      .nth(index);
  }

  public async selectSocket(socket: SidebarSocket, index: number = 0) {
    const locator = this.locateSocketLink(socket, index);
    await locator.click();
  }

  public async assertSockets(queries: Array<SidebarSocket>) {
    const linkLocators = this.nav
      .getByRole('button')
      .filter({ has: this.page.getByRole('img', { name: /Connecting|Connected|Disconnected/ }) });

    await expect(linkLocators).toHaveCount(queries.length);

    for (let i = 0; i < queries.length; i++) {
      const { url, status } = queries[i];
      const linkLocator = linkLocators.nth(i);

      await expect(linkLocator, `Sidebar socket #${i + 1} should have url: "${url}"`).toContainText(
        url,
      );

      await expect(
        linkLocator.getByRole('img', { name: status, exact: true }),
        `Sidebar socket #${i + 1} should show status "${status}"`,
      ).toBeVisible();
    }
  }

  public locateSocketCloseButton(url: string, index: number = 0): Locator {
    return this.nav
      .getByRole('button', { name: `Close connection to ${url}`, exact: true })
      .nth(index);
  }

  public async clickSocketCloseButton(url: string, index: number = 0) {
    await this.locateSocketCloseButton(url, index).click();
  }

  public async hoverSocketCloseButton(url: string, index: number = 0) {
    await this.locateSocketCloseButton(url, index).hover();
  }
}
