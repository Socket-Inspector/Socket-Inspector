import type { Page } from '@playwright/test';
import { MessageComposerModel } from './messageComposerModel';
import { MessageDetailModel } from './messageDetailModel';
import { MessageTableModel } from './messageTableModel';

export class DevtoolsModel {
  public readonly table: MessageTableModel;
  public readonly detail: MessageDetailModel;
  public readonly composer: MessageComposerModel;
  
  private readonly page: Page;
  private readonly devtoolsPanelUrl: string;

  constructor(page: Page, devtoolsPanelUrl: string) {
    this.page = page;
    this.devtoolsPanelUrl = devtoolsPanelUrl;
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
