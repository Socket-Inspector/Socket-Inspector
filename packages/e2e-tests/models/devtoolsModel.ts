import type { Page } from '@playwright/test';
import { CloseSocketModel } from './closeSocketModel';
import { MessageComposerModel } from './messageComposerModel';
import { MessageDetailModel } from './messageDetailModel';
import { MessageTableModel } from './messageTableModel';
import { SidebarModel } from './sidebarModel';

export class DevtoolsModel {
  public readonly sidebar: SidebarModel;
  public readonly closeSocketPopup: CloseSocketModel;
  public readonly table: MessageTableModel;
  public readonly detail: MessageDetailModel;
  public readonly composer: MessageComposerModel;

  private readonly page: Page;
  private readonly devtoolsPanelUrl: string;

  constructor(page: Page, devtoolsPanelUrl: string) {
    this.page = page;
    this.devtoolsPanelUrl = devtoolsPanelUrl;
    this.sidebar = new SidebarModel(page);
    this.closeSocketPopup = new CloseSocketModel(page);
    this.table = new MessageTableModel(page);
    this.detail = new MessageDetailModel(page);
    this.composer = new MessageComposerModel(page);
  }

  public async open() {
    await this.page.goto(this.devtoolsPanelUrl);
  }

  public async focus() {
    await this.page.bringToFront();
  }
}
