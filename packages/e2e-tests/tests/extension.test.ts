import { test, expect } from '../fixtures';
import { DevtoolsPanelModel, type TableCloseRow } from '../page-models/devtoolsPanelModel';
import { SidebarPageModel } from '../page-models/sidebarPageModel';
import { assertVisible } from '../playwrightHelpers';

test("if page has no websockets, then 'No WebSockets Detected' text displays", async ({
  page,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  await expect(sidebar.locators.sidebarHeader).toBeVisible();
  await expect(sidebar.locators.noWebsocketsText).toBeVisible();
});

test("if page has websockets, but none are selected, then 'Select a WebSocket' text displays", async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await devtoolsPanel.bringToFront();
  await expect(sidebar.locators.sidebarHeader).toBeVisible();
  await expect(sidebar.locators.selectWebsocketText).toBeVisible();
  await expect(
    sidebar.locateSocketLink({ url: connection.url, status: 'Connected' }),
  ).toBeVisible();
});

test('table can capture messages from host page', async ({ page, harness, devtoolsPanelUrl }) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping');
  await connection.server.expectMessages(['ping']);
  await connection.server.send('pong');
  await connection.client.expectMessages(['pong']);

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);
  await assertVisible(devtoolsPanel.locators.selectMessageText);
});

test('if the host page sends multiple messages to the server, then the table shows all of them', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping 1');
  await connection.client.send('ping 2');
  await connection.server.expectMessages(['ping 1', 'ping 2']);

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping 1', direction: 'outgoing' },
    { type: 'message', text: 'ping 2', direction: 'outgoing' },
  ]);
});

test('if the server sends multiple messages to the host page, then the table shows all of them', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.server.send('pong 1');
  await connection.server.send('pong 2');
  await connection.client.expectMessages(['pong 1', 'pong 2']);

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'pong 1', direction: 'incoming' },
    { type: 'message', text: 'pong 2', direction: 'incoming' },
  ]);
});

test('clearing the table messages', async ({ page, harness, devtoolsPanelUrl }) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping');
  await connection.server.expectMessages(['ping']);
  await connection.server.send('pong');
  await connection.client.expectMessages(['pong']);

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);

  await devtoolsPanel.clearTableMessages();
  await devtoolsPanel.assertTableMessages([]);
  await assertVisible(devtoolsPanel.locators.noMessagesCapturedText);
});

test('using the direction dropdown', async ({ page, harness, devtoolsPanelUrl }) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping');
  await connection.server.expectMessages(['ping']);
  await connection.server.send('pong');
  await connection.client.expectMessages(['pong']);

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);

  await devtoolsPanel.selectDirectionFilter('Sent');
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
  ]);

  await devtoolsPanel.selectDirectionFilter('Received');
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);

  await devtoolsPanel.selectDirectionFilter('All');
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);
});

test('using the searchbox', async ({ page, harness, devtoolsPanelUrl }) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping');
  await connection.server.expectMessages(['ping']);
  await connection.server.send('pong');
  await connection.client.expectMessages(['pong']);

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);

  await devtoolsPanel.enterSearchText('ping');
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
  ]);

  await devtoolsPanel.enterSearchText('pong');
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);

  await devtoolsPanel.clearSearchText();
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);
});

test('it shows a close row when the client closes with a code and reason', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.close({ code: 4001, reason: 'session expired' });
  await connection.server.expectClosed({ code: 4001, reason: 'session expired' });

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Disconnected' });

  await devtoolsPanel.assertTableMessages([
    { type: 'close', text: 'Connection Closed: 4001 — session expired' },
  ]);
  await assertVisible(devtoolsPanel.locators.connectionClosedText);
});

test('it shows a close row when the client closes without a code', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.close();
  await connection.server.expectClosed();

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Disconnected' });

  await devtoolsPanel.assertTableMessages([
    { type: 'close', text: 'Connection Closed: 1005 No Status Received' },
  ]);
});

test('it shows a close row when the server closes with a standard code', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.server.close({ code: 1000 });
  await connection.client.expectClosed({ code: 1000, reason: '' });

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Disconnected' });

  await devtoolsPanel.assertTableMessages([
    { type: 'close', text: 'Connection Closed: 1000 Normal Closure' },
  ]);
});

test('it adds a close row after the messages when the selected socket closes', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await connection.client.send('ping');
  await connection.server.expectMessages(['ping']);
  await connection.server.send('pong');
  await connection.client.expectMessages(['pong']);

  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);

  await connection.server.close({ code: 4000, reason: 'server shutting down' });
  await connection.client.expectClosed({ code: 4000, reason: 'server shutting down' });

  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
    { type: 'close', text: 'Connection Closed: 4000 — server shutting down' },
  ]);
});

test('open sockets have no close row', async ({ page, harness, devtoolsPanelUrl }) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await devtoolsPanel.assertTableMessages([]);

  await connection.client.send('ping');
  await connection.server.expectMessages(['ping']);

  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
  ]);
});

test('the searchbox matches against the close row text', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping');
  await connection.server.expectMessages(['ping']);
  await connection.server.send('pong');
  await connection.client.expectMessages(['pong']);
  await connection.server.close({ code: 1000, reason: 'session expired' });
  await connection.client.expectClosed({ code: 1000, reason: 'session expired' });

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Disconnected' });

  const closeRow: TableCloseRow = {
    type: 'close',
    text: 'Connection Closed: 1000 Normal Closure — session expired',
  };

  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
    closeRow,
  ]);

  // matches the "Connection Closed" prefix (case-insensitive)
  await devtoolsPanel.enterSearchText('closed');
  await devtoolsPanel.assertTableMessages([closeRow]);

  // matches the close code
  await devtoolsPanel.enterSearchText('1000');
  await devtoolsPanel.assertTableMessages([closeRow]);

  // matches the close code label (case-insensitive)
  await devtoolsPanel.enterSearchText('normal');
  await devtoolsPanel.assertTableMessages([closeRow]);

  // matches the close reason
  await devtoolsPanel.enterSearchText('expired');
  await devtoolsPanel.assertTableMessages([closeRow]);

  // search that only matches a message hides the close row
  await devtoolsPanel.enterSearchText('ping');
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
  ]);

  // search that matches nothing hides every row
  await devtoolsPanel.enterSearchText('no match');
  await devtoolsPanel.assertTableMessages([]);

  await devtoolsPanel.clearSearchText();
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
    closeRow,
  ]);
});

test('the direction dropdown does not hide the close row', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping');
  await connection.server.expectMessages(['ping']);
  await connection.server.send('pong');
  await connection.client.expectMessages(['pong']);
  await connection.server.close({ code: 1000 });
  await connection.client.expectClosed({ code: 1000, reason: '' });

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Disconnected' });

  const closeRow: TableCloseRow = { type: 'close', text: 'Connection Closed: 1000 Normal Closure' };

  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
    closeRow,
  ]);

  await devtoolsPanel.selectDirectionFilter('Sent');
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    closeRow,
  ]);

  await devtoolsPanel.selectDirectionFilter('Received');
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'pong', direction: 'incoming' },
    closeRow,
  ]);

  // the direction filter and search combine: the close row still needs to match the search
  await devtoolsPanel.enterSearchText('pong');
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);

  await devtoolsPanel.enterSearchText('normal');
  await devtoolsPanel.assertTableMessages([closeRow]);

  await devtoolsPanel.clearSearchText();
  await devtoolsPanel.selectDirectionFilter('All');
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
    closeRow,
  ]);
});

test('clearing the table keeps the close row', async ({ page, harness, devtoolsPanelUrl }) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping');
  await connection.server.close({ code: 1000 });
  await devtoolsPanel.bringToFront();

  await sidebar.clickSocketLink({ url: connection.url, status: 'Disconnected' });

  const closeRow: TableCloseRow = { type: 'close', text: 'Connection Closed: 1000 Normal Closure' };
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    closeRow,
  ]);

  await devtoolsPanel.clearTableMessages();
  await devtoolsPanel.assertTableMessages([closeRow]);
  await assertVisible(devtoolsPanel.locators.connectionClosedText);
});

test('pausing capture does not hide the close row', async ({ page, harness, devtoolsPanelUrl }) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await connection.client.send('ping');
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
  ]);

  await devtoolsPanel.togglePauseCapture();
  await connection.server.close({ code: 1000 });

  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'close', text: 'Connection Closed: 1000 Normal Closure' },
  ]);
});

test('a selected socket that closes before any messages shows only the close row', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await devtoolsPanel.assertTableMessages([]);
  await assertVisible(devtoolsPanel.locators.noMessagesCapturedText);

  await connection.client.close({ code: 1000 });

  await devtoolsPanel.assertTableMessages([
    { type: 'close', text: 'Connection Closed: 1000 Normal Closure' },
  ]);
  await assertVisible(devtoolsPanel.locators.connectionClosedText);
});
