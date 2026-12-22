import { test } from '../fixtures';

test('it can send a message to the server', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await extension.focus();
  await extension.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await extension.table.assertMessages([]);

  const toServer = JSON.stringify({ from: 'composer', to: 'server' });
  await extension.composer.selectDestination('Server');
  await extension.composer.selectPayloadType('JSON');
  await extension.composer.enterPayload(toServer);
  await extension.composer.submitMessage();

  await connection.server.expectMessages([toServer]);
  await connection.client.expectMessagesToStay([]);
  await extension.table.assertMessages([
    { type: 'message', text: toServer, direction: 'outgoing' },
  ]);

  await connection.server.send('pong');
  await connection.client.expectMessages(['pong']);
  await extension.table.assertMessages([
    { type: 'message', text: toServer, direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);
});

test('it can send a message to the client', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await extension.focus();
  await extension.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await extension.table.assertMessages([]);

  const toClient = JSON.stringify({ from: 'composer', to: 'client' });
  await extension.composer.selectDestination('Client');
  await extension.composer.selectPayloadType('JSON');
  await extension.composer.enterPayload(toClient);
  await extension.composer.submitMessage();

  await connection.client.expectMessages([toClient]);
  await connection.server.expectMessagesToStay([]);
  await extension.table.assertMessages([
    { type: 'message', text: toClient, direction: 'incoming' },
  ]);
});

test('if the client replies to a custom message synchronously in its message listener, then the reply appears after the custom message in the table', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;
  await connection.client.replyOnMessage({ when: 'ping', reply: 'pong' });

  await extension.focus();
  await extension.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await extension.table.assertMessages([]);

  await extension.composer.selectDestination('Client');
  await extension.composer.selectPayloadType('Text');
  await extension.composer.enterPayload('ping');
  await extension.composer.submitMessage();

  await connection.client.expectMessages(['ping']);
  await connection.server.expectMessages(['pong']);
  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'incoming' },
    { type: 'message', text: 'pong', direction: 'outgoing' },
  ]);
});

test('it shows an error if payload is empty', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await extension.focus();
  await extension.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await extension.composer.assertNoErrors();

  await extension.composer.selectDestination('Server');
  await extension.composer.selectPayloadType('JSON');
  await extension.composer.submitMessage();
  await extension.composer.assertError('Payload must not be empty');
  await extension.table.assertMessages([]);

  await extension.composer.selectPayloadType('Text');
  await extension.composer.assertNoErrors();
  await extension.composer.submitMessage();
  await extension.composer.assertError('Payload must not be empty');
  await extension.table.assertMessages([]);
});

test('correcting an empty payload error allows the message to be sent', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await extension.focus();
  await extension.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await extension.composer.selectDestination('Client');
  await extension.composer.selectPayloadType('JSON');
  await extension.composer.submitMessage();
  await extension.composer.assertError('Payload must not be empty');
  await extension.table.assertMessages([]);

  const toClient = JSON.stringify({ from: 'composer', to: 'client' });
  await extension.composer.enterPayload(toClient);
  await extension.composer.submitMessage();
  await extension.composer.assertNoErrors();

  await connection.client.expectMessages([toClient]);
  await extension.table.assertMessages([
    { type: 'message', text: toClient, direction: 'incoming' },
  ]);
});

test('it can still send a message when the websocket is paused', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await extension.focus();
  await extension.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await connection.client.send('baseline ping');
  await connection.server.expectMessages(['baseline ping']);
  await connection.server.send('baseline pong');
  await connection.client.expectMessages(['baseline pong']);

  await extension.table.clearMessages();
  await extension.table.assertMessages([]);
  await extension.table.togglePauseCapture();

  const toServer = JSON.stringify({ from: 'composer', to: 'server' });
  await extension.composer.selectDestination('Server');
  await extension.composer.selectPayloadType('JSON');
  await extension.composer.enterPayload(toServer);
  await extension.composer.submitMessage();

  await connection.server.expectMessages(['baseline ping', toServer]);
  await extension.table.assertMessages([
    { type: 'message', text: toServer, direction: 'outgoing' },
  ]);

  await connection.server.send('blocked pong');
  await connection.client.expectMessagesToStay(['baseline pong']);

  const toClient = JSON.stringify({ from: 'composer', to: 'client' });
  await extension.composer.selectDestination('Client');
  await extension.composer.clearPayload();
  await extension.composer.enterPayload(toClient);
  await extension.composer.submitMessage();

  await connection.client.expectMessages(['baseline pong', toClient]);
  await extension.table.assertMessages([
    { type: 'message', text: toServer, direction: 'outgoing' },
    { type: 'message', text: toClient, direction: 'incoming' },
  ]);
});

test('it shows an error when sending invalid json', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await extension.focus();
  await extension.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await extension.composer.assertNoErrors();

  await extension.composer.selectDestination('Server');
  await extension.composer.selectPayloadType('JSON');
  await extension.composer.enterPayload('{from:composer"');
  await extension.composer.submitMessage();

  await extension.composer.assertError('Payload must be valid JSON');
  await connection.server.expectMessagesToStay([]);
  await extension.table.assertMessages([]);
});

test('it shows an error when sending a message on a closed socket', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.close();
  await connection.server.expectClosed();

  await extension.focus();
  await extension.sidebar.clickSocketLink({ url: connection.url, status: 'Disconnected' });
  await extension.composer.assertNoErrors();

  await extension.composer.selectDestination('Server');
  await extension.composer.selectPayloadType('JSON');
  await extension.composer.enterPayload(JSON.stringify({ from: 'composer', to: 'server' }));
  await extension.composer.submitMessage();

  await extension.composer.assertError('Cannot send a message on a closed socket');
  await connection.server.expectMessagesToStay([]);
  await extension.table.assertMessages([
    { type: 'close', text: 'Connection Closed: 1005 No Status Received' },
  ]);
});

test('it can copy a JSON message from message detail to the composer', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  const jsonMessage = JSON.stringify({ greeting: 'hello' });
  await connection.client.send(jsonMessage);

  await extension.focus();
  await extension.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await extension.composer.selectPayloadType('Text');

  await extension.table.selectMessage({
    type: 'message',
    text: jsonMessage,
    direction: 'outgoing',
  });
  await extension.detail.copyToComposer();

  await extension.composer.assertDestination('Server');
  await extension.composer.assertPayloadType('JSON');
  await extension.composer.assertPayload(jsonMessage);

  // Editing the composer and copying the same message again restores the copied value
  await extension.composer.enterPayload('edited');
  await extension.detail.copyToComposer();
  await extension.composer.assertPayload(jsonMessage);

  await extension.composer.submitMessage();
  await connection.server.expectMessages([jsonMessage, jsonMessage]);
});

test('copying a message to the composer clears any active composer error', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  const message = JSON.stringify({ greeting: 'hello' });
  await connection.client.send(message);

  await extension.focus();
  await extension.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await extension.composer.submitMessage();
  await extension.composer.assertError('Payload must not be empty');

  await extension.table.copyMessageToComposer({
    type: 'message',
    text: message,
    direction: 'outgoing',
  });
  await extension.composer.assertNoErrors();
});

test('it can copy a plain text message from the table context menu to the composer', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  const textMessage = 'plain text from server';
  await connection.server.send(textMessage);

  await extension.focus();
  await extension.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await extension.composer.selectDestination('Server');
  await extension.composer.selectPayloadType('JSON');

  await extension.table.copyMessageToComposer({
    type: 'message',
    text: textMessage,
    direction: 'incoming',
  });

  await extension.composer.assertNoErrors();
  await extension.composer.assertDestination('Client');
  await extension.composer.assertPayloadType('Text');
  await extension.composer.assertPayload(textMessage);

  await extension.composer.submitMessage();
  await connection.client.expectMessages([textMessage, textMessage]);
});

test('when user switches sockets, composer value is unchanged but errors are cleared', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const closedConnection = hostPage.connection;
  await closedConnection.client.close();

  const openConnection = await hostPage.addConnection();

  await extension.focus();
  await extension.sidebar.clickSocketLink({
    url: closedConnection.url,
    status: 'Disconnected',
  });

  const payload = 'keep this payload';
  await extension.composer.selectDestination('Server');
  await extension.composer.selectPayloadType('Text');
  await extension.composer.enterPayload(payload);
  await extension.composer.submitMessage();
  await extension.composer.assertError('Cannot send a message on a closed socket');

  // Clicking the already-selected socket keeps the active error
  await extension.sidebar.clickSocketLink({
    url: closedConnection.url,
    status: 'Disconnected',
  });
  await extension.composer.assertError('Cannot send a message on a closed socket');

  // Switching to a different socket clears the error while preserving composer values
  await extension.sidebar.clickSocketLink({ url: openConnection.url, status: 'Connected' });
  await extension.composer.assertNoErrors();
  await extension.composer.assertDestination('Server');
  await extension.composer.assertPayloadType('Text');
  await extension.composer.assertPayload(payload);

  await extension.composer.submitMessage();
  await openConnection.server.expectMessages([payload]);
});
