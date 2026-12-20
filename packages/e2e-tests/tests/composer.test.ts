import { test } from '../fixtures';
import { DevtoolsPanelModel } from '../page-models/devtoolsPanelModel';
import { SidebarPageModel } from '../page-models/sidebarPageModel';

test('it can send a message to the server', async ({ page, harness, devtoolsPanelUrl }) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await devtoolsPanel.assertTableMessages([]);

  const toServer = JSON.stringify({ from: 'composer', to: 'server' });
  await devtoolsPanel.selectComposerDestination('Server');
  await devtoolsPanel.selectComposerPayloadType('JSON');
  await devtoolsPanel.enterComposerPayload(toServer);
  await devtoolsPanel.submitComposerMessage();

  await connection.server.expectMessages([toServer]);
  await connection.client.expectMessagesToStay([]);
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: toServer, direction: 'outgoing' },
  ]);

  await connection.server.send('pong');
  await connection.client.expectMessages(['pong']);
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: toServer, direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);
});

test('it can send a message to the client', async ({ page, harness, devtoolsPanelUrl }) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await devtoolsPanel.assertTableMessages([]);

  const toClient = JSON.stringify({ from: 'composer', to: 'client' });
  await devtoolsPanel.selectComposerDestination('Client');
  await devtoolsPanel.selectComposerPayloadType('JSON');
  await devtoolsPanel.enterComposerPayload(toClient);
  await devtoolsPanel.submitComposerMessage();

  await connection.client.expectMessages([toClient]);
  await connection.server.expectMessagesToStay([]);
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: toClient, direction: 'incoming' },
  ]);
});

test('if the client replies to a custom message synchronously in its message listener, then the reply appears after the custom message in the table', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;
  await connection.client.replyOnMessage({ when: 'ping', reply: 'pong' });

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await devtoolsPanel.assertTableMessages([]);

  await devtoolsPanel.selectComposerDestination('Client');
  await devtoolsPanel.selectComposerPayloadType('Text');
  await devtoolsPanel.enterComposerPayload('ping');
  await devtoolsPanel.submitComposerMessage();

  await connection.client.expectMessages(['ping']);
  await connection.server.expectMessages(['pong']);
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: 'ping', direction: 'incoming' },
    { type: 'message', text: 'pong', direction: 'outgoing' },
  ]);
});

test('it shows an error if payload is empty', async ({ page, harness, devtoolsPanelUrl }) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await devtoolsPanel.assertNoComposerErrors();

  await devtoolsPanel.selectComposerDestination('Server');
  await devtoolsPanel.selectComposerPayloadType('JSON');
  await devtoolsPanel.submitComposerMessage();
  await devtoolsPanel.assertComposerError('Payload must not be empty');
  await devtoolsPanel.assertTableMessages([]);

  await devtoolsPanel.selectComposerPayloadType('Text');
  await devtoolsPanel.assertNoComposerErrors();
  await devtoolsPanel.submitComposerMessage();
  await devtoolsPanel.assertComposerError('Payload must not be empty');
  await devtoolsPanel.assertTableMessages([]);
});

test('correcting an empty payload error allows the message to be sent', async ({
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

  await devtoolsPanel.selectComposerDestination('Client');
  await devtoolsPanel.selectComposerPayloadType('JSON');
  await devtoolsPanel.submitComposerMessage();
  await devtoolsPanel.assertComposerError('Payload must not be empty');
  await devtoolsPanel.assertTableMessages([]);

  const toClient = JSON.stringify({ from: 'composer', to: 'client' });
  await devtoolsPanel.enterComposerPayload(toClient);
  await devtoolsPanel.submitComposerMessage();
  await devtoolsPanel.assertNoComposerErrors();

  await connection.client.expectMessages([toClient]);
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: toClient, direction: 'incoming' },
  ]);
});

test('it can still send a message when the websocket is paused', async ({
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

  await connection.client.send('baseline ping');
  await connection.server.expectMessages(['baseline ping']);
  await connection.server.send('baseline pong');
  await connection.client.expectMessages(['baseline pong']);

  await devtoolsPanel.clearTableMessages();
  await devtoolsPanel.assertTableMessages([]);
  await devtoolsPanel.togglePauseCapture();

  const toServer = JSON.stringify({ from: 'composer', to: 'server' });
  await devtoolsPanel.selectComposerDestination('Server');
  await devtoolsPanel.selectComposerPayloadType('JSON');
  await devtoolsPanel.enterComposerPayload(toServer);
  await devtoolsPanel.submitComposerMessage();

  await connection.server.expectMessages(['baseline ping', toServer]);
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: toServer, direction: 'outgoing' },
  ]);

  await connection.server.send('blocked pong');
  await connection.client.expectMessagesToStay(['baseline pong']);

  const toClient = JSON.stringify({ from: 'composer', to: 'client' });
  await devtoolsPanel.selectComposerDestination('Client');
  await devtoolsPanel.clearComposerPayload();
  await devtoolsPanel.enterComposerPayload(toClient);
  await devtoolsPanel.submitComposerMessage();

  await connection.client.expectMessages(['baseline pong', toClient]);
  await devtoolsPanel.assertTableMessages([
    { type: 'message', text: toServer, direction: 'outgoing' },
    { type: 'message', text: toClient, direction: 'incoming' },
  ]);
});

test('it shows an error when sending invalid json', async ({ page, harness, devtoolsPanelUrl }) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await devtoolsPanel.assertNoComposerErrors();

  await devtoolsPanel.selectComposerDestination('Server');
  await devtoolsPanel.selectComposerPayloadType('JSON');
  await devtoolsPanel.enterComposerPayload('{from:composer"');
  await devtoolsPanel.submitComposerMessage();

  await devtoolsPanel.assertComposerError('Payload must be valid JSON');
  await connection.server.expectMessagesToStay([]);
  await devtoolsPanel.assertTableMessages([]);
});

test('it shows an error when sending a message on a closed socket', async ({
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
  await devtoolsPanel.assertNoComposerErrors();

  await devtoolsPanel.selectComposerDestination('Server');
  await devtoolsPanel.selectComposerPayloadType('JSON');
  await devtoolsPanel.enterComposerPayload(JSON.stringify({ from: 'composer', to: 'server' }));
  await devtoolsPanel.submitComposerMessage();

  await devtoolsPanel.assertComposerError('Cannot send a message on a closed socket');
  await connection.server.expectMessagesToStay([]);
  await devtoolsPanel.assertTableMessages([
    { type: 'close', text: 'Connection Closed: 1005 No Status Received' },
  ]);
});

test('it can copy a JSON message from message detail to the composer', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  const jsonMessage = JSON.stringify({ greeting: 'hello' });
  await connection.client.send(jsonMessage);

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await devtoolsPanel.selectComposerPayloadType('Text');

  await devtoolsPanel.selectTableMessage({
    type: 'message',
    text: jsonMessage,
    direction: 'outgoing',
  });
  await devtoolsPanel.copySelectedMessageToComposer();

  await devtoolsPanel.assertComposerDestination('Server');
  await devtoolsPanel.assertComposerPayloadType('JSON');
  await devtoolsPanel.assertComposerPayload(jsonMessage);

  // Editing the composer and copying the same message again restores the copied value
  await devtoolsPanel.enterComposerPayload('edited');
  await devtoolsPanel.assertComposerPayload('edited');
  await devtoolsPanel.copySelectedMessageToComposer();
  await devtoolsPanel.assertComposerPayload(jsonMessage);

  await devtoolsPanel.submitComposerMessage();
  await connection.server.expectMessages([jsonMessage, jsonMessage]);
});

test('copying a message to the composer clears any active composer error', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  const message = JSON.stringify({ greeting: 'hello' });
  await connection.client.send(message);

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await devtoolsPanel.submitComposerMessage();
  await devtoolsPanel.assertComposerError('Payload must not be empty');

  await devtoolsPanel.copyTableMessageToComposer({
    type: 'message',
    text: message,
    direction: 'outgoing',
  });
  await devtoolsPanel.assertNoComposerErrors();
});

test('it can copy a plain text message from the table context menu to the composer', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  const textMessage = 'plain text from server';
  await connection.server.send(textMessage);

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await devtoolsPanel.selectComposerDestination('Server');
  await devtoolsPanel.selectComposerPayloadType('JSON');

  await devtoolsPanel.copyTableMessageToComposer({
    type: 'message',
    text: textMessage,
    direction: 'incoming',
  });

  await devtoolsPanel.assertNoComposerErrors();
  await devtoolsPanel.assertComposerDestination('Client');
  await devtoolsPanel.assertComposerPayloadType('Text');
  await devtoolsPanel.assertComposerPayload(textMessage);

  await devtoolsPanel.submitComposerMessage();
  await connection.client.expectMessages([textMessage, textMessage]);
});

test('when user switches sockets, composer value is unchanged but errors are cleared', async ({
  page,
  harness,
  devtoolsPanelUrl,
}) => {
  const devtoolsPanel = new DevtoolsPanelModel(page, devtoolsPanelUrl);
  const sidebar = new SidebarPageModel(page, devtoolsPanelUrl);
  await devtoolsPanel.loadDevtoolsPanel();

  const hostPage = await harness.openHostPage();
  const closedConnection = hostPage.connection;
  await closedConnection.client.close();
  await closedConnection.server.expectClosed();

  const openConnection = await hostPage.addConnection();

  await devtoolsPanel.bringToFront();
  await sidebar.clickSocketLink({ url: closedConnection.url, status: 'Disconnected' });

  const payload = 'keep this payload';
  await devtoolsPanel.selectComposerDestination('Server');
  await devtoolsPanel.selectComposerPayloadType('Text');
  await devtoolsPanel.enterComposerPayload(payload);
  await devtoolsPanel.submitComposerMessage();
  await devtoolsPanel.assertComposerError('Cannot send a message on a closed socket');

  // Clicking the already-selected socket keeps the active error
  await sidebar.clickSocketLink({ url: closedConnection.url, status: 'Disconnected' });
  await devtoolsPanel.assertComposerError('Cannot send a message on a closed socket');

  // Switching to a different socket clears the error while preserving composer values
  await sidebar.clickSocketLink({ url: openConnection.url, status: 'Connected' });
  await devtoolsPanel.assertNoComposerErrors();
  await devtoolsPanel.assertComposerDestination('Server');
  await devtoolsPanel.assertComposerPayloadType('Text');
  await devtoolsPanel.assertComposerPayload(payload);

  await devtoolsPanel.submitComposerMessage();
  await openConnection.server.expectMessages([payload]);
});
