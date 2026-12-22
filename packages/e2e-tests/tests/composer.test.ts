import { test } from '../fixtures';
import { DevtoolsPanelModel } from '../page-models/devtoolsPanelModel';
import { SidebarPageModel } from '../page-models/sidebarPageModel';

test('it can send a message to the server', async ({ page, harness, devtoolsPanelUrl }) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await devtoolsPanel.table.assertMessages([]);

  const toServer = JSON.stringify({ from: 'composer', to: 'server' });
  await devtoolsPanel.composer.selectDestination('Server');
  await devtoolsPanel.composer.selectPayloadType('JSON');
  await devtoolsPanel.composer.enterPayload(toServer);
  await devtoolsPanel.composer.submitMessage();

  await connection.server.expectMessages([toServer]);
  await connection.client.expectMessagesToStay([]);
  await devtoolsPanel.table.assertMessages([
    { type: 'message', text: toServer, direction: 'outgoing' },
  ]);

  await connection.server.send('pong');
  await connection.client.expectMessages(['pong']);
  await devtoolsPanel.table.assertMessages([
    { type: 'message', text: toServer, direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);
});

test('it can send a message to the client', async ({ page, harness, devtoolsPanelUrl }) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await devtoolsPanel.table.assertMessages([]);

  const toClient = JSON.stringify({ from: 'composer', to: 'client' });
  await devtoolsPanel.composer.selectDestination('Client');
  await devtoolsPanel.composer.selectPayloadType('JSON');
  await devtoolsPanel.composer.enterPayload(toClient);
  await devtoolsPanel.composer.submitMessage();

  await connection.client.expectMessages([toClient]);
  await connection.server.expectMessagesToStay([]);
  await devtoolsPanel.table.assertMessages([
    { type: 'message', text: toClient, direction: 'incoming' },
  ]);
});

test('if the client replies to a custom message synchronously in its message listener, then the reply appears after the custom message in the table', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;
  await connection.client.replyOnMessage({ when: 'ping', reply: 'pong' });

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await devtoolsPanel.table.assertMessages([]);

  await devtoolsPanel.composer.selectDestination('Client');
  await devtoolsPanel.composer.selectPayloadType('Text');
  await devtoolsPanel.composer.enterPayload('ping');
  await devtoolsPanel.composer.submitMessage();

  await connection.client.expectMessages(['ping']);
  await connection.server.expectMessages(['pong']);
  await devtoolsPanel.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'incoming' },
    { type: 'message', text: 'pong', direction: 'outgoing' },
  ]);
});

test('it shows an error if payload is empty', async ({ page, harness, devtoolsPanelUrl }) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await devtoolsPanel.composer.assertNoErrors();

  await devtoolsPanel.composer.selectDestination('Server');
  await devtoolsPanel.composer.selectPayloadType('JSON');
  await devtoolsPanel.composer.submitMessage();
  await devtoolsPanel.composer.assertError('Payload must not be empty');
  await devtoolsPanel.table.assertMessages([]);

  await devtoolsPanel.composer.selectPayloadType('Text');
  await devtoolsPanel.composer.assertNoErrors();
  await devtoolsPanel.composer.submitMessage();
  await devtoolsPanel.composer.assertError('Payload must not be empty');
  await devtoolsPanel.table.assertMessages([]);
});

test('correcting an empty payload error allows the message to be sent', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await devtoolsPanel.composer.selectDestination('Client');
  await devtoolsPanel.composer.selectPayloadType('JSON');
  await devtoolsPanel.composer.submitMessage();
  await devtoolsPanel.composer.assertError('Payload must not be empty');
  await devtoolsPanel.table.assertMessages([]);

  const toClient = JSON.stringify({ from: 'composer', to: 'client' });
  await devtoolsPanel.composer.enterPayload(toClient);
  await devtoolsPanel.composer.submitMessage();
  await devtoolsPanel.composer.assertNoErrors();

  await connection.client.expectMessages([toClient]);
  await devtoolsPanel.table.assertMessages([
    { type: 'message', text: toClient, direction: 'incoming' },
  ]);
});

test('it can still send a message when the websocket is paused', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await connection.client.send('baseline ping');
  await connection.server.expectMessages(['baseline ping']);
  await connection.server.send('baseline pong');
  await connection.client.expectMessages(['baseline pong']);

  await devtoolsPanel.table.clearMessages();
  await devtoolsPanel.table.assertMessages([]);
  await devtoolsPanel.table.togglePauseCapture();

  const toServer = JSON.stringify({ from: 'composer', to: 'server' });
  await devtoolsPanel.composer.selectDestination('Server');
  await devtoolsPanel.composer.selectPayloadType('JSON');
  await devtoolsPanel.composer.enterPayload(toServer);
  await devtoolsPanel.composer.submitMessage();

  await connection.server.expectMessages(['baseline ping', toServer]);
  await devtoolsPanel.table.assertMessages([
    { type: 'message', text: toServer, direction: 'outgoing' },
  ]);

  await connection.server.send('blocked pong');
  await connection.client.expectMessagesToStay(['baseline pong']);

  const toClient = JSON.stringify({ from: 'composer', to: 'client' });
  await devtoolsPanel.composer.selectDestination('Client');
  await devtoolsPanel.composer.clearPayload();
  await devtoolsPanel.composer.enterPayload(toClient);
  await devtoolsPanel.composer.submitMessage();

  await connection.client.expectMessages(['baseline pong', toClient]);
  await devtoolsPanel.table.assertMessages([
    { type: 'message', text: toServer, direction: 'outgoing' },
    { type: 'message', text: toClient, direction: 'incoming' },
  ]);
});

test('it shows an error when sending invalid json', async ({ page, harness, devtoolsPanelUrl }) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await devtoolsPanel.composer.assertNoErrors();

  await devtoolsPanel.composer.selectDestination('Server');
  await devtoolsPanel.composer.selectPayloadType('JSON');
  await devtoolsPanel.composer.enterPayload('{from:composer"');
  await devtoolsPanel.composer.submitMessage();

  await devtoolsPanel.composer.assertError('Payload must be valid JSON');
  await connection.server.expectMessagesToStay([]);
  await devtoolsPanel.table.assertMessages([]);
});

test('it shows an error when sending a message on a closed socket', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.close();
  await connection.server.expectClosed();

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Disconnected' });
  await devtoolsPanel.composer.assertNoErrors();

  await devtoolsPanel.composer.selectDestination('Server');
  await devtoolsPanel.composer.selectPayloadType('JSON');
  await devtoolsPanel.composer.enterPayload(JSON.stringify({ from: 'composer', to: 'server' }));
  await devtoolsPanel.composer.submitMessage();

  await devtoolsPanel.composer.assertError('Cannot send a message on a closed socket');
  await connection.server.expectMessagesToStay([]);
  await devtoolsPanel.table.assertMessages([
    { type: 'close', text: 'Connection Closed: 1005 No Status Received' },
  ]);
});

test('it can copy a JSON message from message detail to the composer', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  const jsonMessage = JSON.stringify({ greeting: 'hello' });
  await connection.client.send(jsonMessage);

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await devtoolsPanel.composer.selectPayloadType('Text');

  await devtoolsPanel.table.selectMessage({
    type: 'message',
    text: jsonMessage,
    direction: 'outgoing',
  });
  await devtoolsPanel.copySelectedMessageToComposer();

  await devtoolsPanel.composer.assertDestination('Server');
  await devtoolsPanel.composer.assertPayloadType('JSON');
  await devtoolsPanel.composer.assertPayload(jsonMessage);

  // Editing the composer and copying the same message again restores the copied value
  await devtoolsPanel.composer.enterPayload('edited');
  await devtoolsPanel.copySelectedMessageToComposer();
  await devtoolsPanel.composer.assertPayload(jsonMessage);

  await devtoolsPanel.composer.submitMessage();
  await connection.server.expectMessages([jsonMessage, jsonMessage]);
});

test('copying a message to the composer clears any active composer error', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  const message = JSON.stringify({ greeting: 'hello' });
  await connection.client.send(message);

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await devtoolsPanel.composer.submitMessage();
  await devtoolsPanel.composer.assertError('Payload must not be empty');

  await devtoolsPanel.table.copyMessageToComposer({
    type: 'message',
    text: message,
    direction: 'outgoing',
  });
  await devtoolsPanel.composer.assertNoErrors();
});

test('it can copy a plain text message from the table context menu to the composer', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  const textMessage = 'plain text from server';
  await connection.server.send(textMessage);

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await devtoolsPanel.composer.selectDestination('Server');
  await devtoolsPanel.composer.selectPayloadType('JSON');

  await devtoolsPanel.table.copyMessageToComposer({
    type: 'message',
    text: textMessage,
    direction: 'incoming',
  });

  await devtoolsPanel.composer.assertNoErrors();
  await devtoolsPanel.composer.assertDestination('Client');
  await devtoolsPanel.composer.assertPayloadType('Text');
  await devtoolsPanel.composer.assertPayload(textMessage);

  await devtoolsPanel.composer.submitMessage();
  await connection.client.expectMessages([textMessage, textMessage]);
});

test('when user switches sockets, composer value is unchanged but errors are cleared', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const closedConnection = hostPage.connection;
  await closedConnection.client.close();

  const openConnection = await hostPage.addConnection();

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: closedConnection.url, status: 'Disconnected' });

  const payload = 'keep this payload';
  await devtoolsPanel.composer.selectDestination('Server');
  await devtoolsPanel.composer.selectPayloadType('Text');
  await devtoolsPanel.composer.enterPayload(payload);
  await devtoolsPanel.composer.submitMessage();
  await devtoolsPanel.composer.assertError('Cannot send a message on a closed socket');

  // Clicking the already-selected socket keeps the active error
  await sidebar.clickSocketLink({ url: closedConnection.url, status: 'Disconnected' });
  await devtoolsPanel.composer.assertError('Cannot send a message on a closed socket');

  // Switching to a different socket clears the error while preserving composer values
  await sidebar.clickSocketLink({ url: openConnection.url, status: 'Connected' });
  await devtoolsPanel.composer.assertNoErrors();
  await devtoolsPanel.composer.assertDestination('Server');
  await devtoolsPanel.composer.assertPayloadType('Text');
  await devtoolsPanel.composer.assertPayload(payload);

  await devtoolsPanel.composer.submitMessage();
  await openConnection.server.expectMessages([payload]);
});
