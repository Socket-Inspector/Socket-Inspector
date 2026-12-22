import { test } from '../fixtures';

test('it can send a message to the server', async ({ harness, si }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await si.focus();
  await si.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await si.table.assertMessages([]);

  const toServer = JSON.stringify({ from: 'composer', to: 'server' });
  await si.composer.selectDestination('Server');
  await si.composer.selectPayloadType('JSON');
  await si.composer.enterPayload(toServer);
  await si.composer.submitMessage();

  await connection.server.expectMessages([toServer]);
  await connection.client.expectMessagesToStay([]);
  await si.table.assertMessages([{ type: 'message', text: toServer, direction: 'outgoing' }]);

  await connection.server.send('pong');
  await connection.client.expectMessages(['pong']);
  await si.table.assertMessages([
    { type: 'message', text: toServer, direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);
});

test('it can send a message to the client', async ({ harness, si }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await si.focus();
  await si.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await si.table.assertMessages([]);

  const toClient = JSON.stringify({ from: 'composer', to: 'client' });
  await si.composer.selectDestination('Client');
  await si.composer.selectPayloadType('JSON');
  await si.composer.enterPayload(toClient);
  await si.composer.submitMessage();

  await connection.client.expectMessages([toClient]);
  await connection.server.expectMessagesToStay([]);
  await si.table.assertMessages([{ type: 'message', text: toClient, direction: 'incoming' }]);
});

test('if the client replies to a custom message synchronously in its message listener, then the reply appears after the custom message in the table', async ({
  harness,
  si,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;
  await connection.client.replyOnMessage({ when: 'ping', reply: 'pong' });

  await si.focus();
  await si.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await si.table.assertMessages([]);

  await si.composer.selectDestination('Client');
  await si.composer.selectPayloadType('Text');
  await si.composer.enterPayload('ping');
  await si.composer.submitMessage();

  await connection.client.expectMessages(['ping']);
  await connection.server.expectMessages(['pong']);
  await si.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'incoming' },
    { type: 'message', text: 'pong', direction: 'outgoing' },
  ]);
});

test('it shows an error if payload is empty', async ({ harness, si }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await si.focus();
  await si.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await si.composer.assertNoErrors();

  await si.composer.selectDestination('Server');
  await si.composer.selectPayloadType('JSON');
  await si.composer.submitMessage();
  await si.composer.assertError('Payload must not be empty');
  await si.table.assertMessages([]);

  await si.composer.selectPayloadType('Text');
  await si.composer.assertNoErrors();
  await si.composer.submitMessage();
  await si.composer.assertError('Payload must not be empty');
  await si.table.assertMessages([]);
});

test('correcting an empty payload error allows the message to be sent', async ({ harness, si }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await si.focus();
  await si.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await si.composer.selectDestination('Client');
  await si.composer.selectPayloadType('JSON');
  await si.composer.submitMessage();
  await si.composer.assertError('Payload must not be empty');
  await si.table.assertMessages([]);

  const toClient = JSON.stringify({ from: 'composer', to: 'client' });
  await si.composer.enterPayload(toClient);
  await si.composer.submitMessage();
  await si.composer.assertNoErrors();

  await connection.client.expectMessages([toClient]);
  await si.table.assertMessages([{ type: 'message', text: toClient, direction: 'incoming' }]);
});

test('it can still send a message when the websocket is paused', async ({ harness, si }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await si.focus();
  await si.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await connection.client.send('baseline ping');
  await connection.server.expectMessages(['baseline ping']);
  await connection.server.send('baseline pong');
  await connection.client.expectMessages(['baseline pong']);

  await si.table.clearMessages();
  await si.table.assertMessages([]);
  await si.table.togglePauseCapture();

  const toServer = JSON.stringify({ from: 'composer', to: 'server' });
  await si.composer.selectDestination('Server');
  await si.composer.selectPayloadType('JSON');
  await si.composer.enterPayload(toServer);
  await si.composer.submitMessage();

  await connection.server.expectMessages(['baseline ping', toServer]);
  await si.table.assertMessages([{ type: 'message', text: toServer, direction: 'outgoing' }]);

  await connection.server.send('blocked pong');
  await connection.client.expectMessagesToStay(['baseline pong']);

  const toClient = JSON.stringify({ from: 'composer', to: 'client' });
  await si.composer.selectDestination('Client');
  await si.composer.clearPayload();
  await si.composer.enterPayload(toClient);
  await si.composer.submitMessage();

  await connection.client.expectMessages(['baseline pong', toClient]);
  await si.table.assertMessages([
    { type: 'message', text: toServer, direction: 'outgoing' },
    { type: 'message', text: toClient, direction: 'incoming' },
  ]);
});

test('it shows an error when sending invalid json', async ({ harness, si }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await si.focus();
  await si.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });
  await si.composer.assertNoErrors();

  await si.composer.selectDestination('Server');
  await si.composer.selectPayloadType('JSON');
  await si.composer.enterPayload('{from:composer"');
  await si.composer.submitMessage();

  await si.composer.assertError('Payload must be valid JSON');
  await connection.server.expectMessagesToStay([]);
  await si.table.assertMessages([]);
});

test('it shows an error when sending a message on a closed socket', async ({ harness, si }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.close();
  await connection.server.expectClosed();

  await si.focus();
  await si.sidebar.clickSocketLink({ url: connection.url, status: 'Disconnected' });
  await si.composer.assertNoErrors();

  await si.composer.selectDestination('Server');
  await si.composer.selectPayloadType('JSON');
  await si.composer.enterPayload(JSON.stringify({ from: 'composer', to: 'server' }));
  await si.composer.submitMessage();

  await si.composer.assertError('Cannot send a message on a closed socket');
  await connection.server.expectMessagesToStay([]);
  await si.table.assertMessages([
    { type: 'close', text: 'Connection Closed: 1005 No Status Received' },
  ]);
});

test('it can copy a JSON message from message detail to the composer', async ({ harness, si }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  const jsonMessage = JSON.stringify({ greeting: 'hello' });
  await connection.client.send(jsonMessage);

  await si.focus();
  await si.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await si.composer.selectPayloadType('Text');

  await si.table.selectMessage({
    type: 'message',
    text: jsonMessage,
    direction: 'outgoing',
  });
  await si.detail.copyToComposer();

  await si.composer.assertDestination('Server');
  await si.composer.assertPayloadType('JSON');
  await si.composer.assertPayload(jsonMessage);

  // Editing the composer and copying the same message again restores the copied value
  await si.composer.enterPayload('edited');
  await si.detail.copyToComposer();
  await si.composer.assertPayload(jsonMessage);

  await si.composer.submitMessage();
  await connection.server.expectMessages([jsonMessage, jsonMessage]);
});

test('copying a message to the composer clears any active composer error', async ({
  harness,
  si,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  const message = JSON.stringify({ greeting: 'hello' });
  await connection.client.send(message);

  await si.focus();
  await si.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await si.composer.submitMessage();
  await si.composer.assertError('Payload must not be empty');

  await si.table.copyMessageToComposer({
    type: 'message',
    text: message,
    direction: 'outgoing',
  });
  await si.composer.assertNoErrors();
});

test('it can copy a plain text message from the table context menu to the composer', async ({
  harness,
  si,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  const textMessage = 'plain text from server';
  await connection.server.send(textMessage);

  await si.focus();
  await si.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await si.composer.selectDestination('Server');
  await si.composer.selectPayloadType('JSON');

  await si.table.copyMessageToComposer({
    type: 'message',
    text: textMessage,
    direction: 'incoming',
  });

  await si.composer.assertNoErrors();
  await si.composer.assertDestination('Client');
  await si.composer.assertPayloadType('Text');
  await si.composer.assertPayload(textMessage);

  await si.composer.submitMessage();
  await connection.client.expectMessages([textMessage, textMessage]);
});

test('when user switches sockets, composer value is unchanged but errors are cleared', async ({
  harness,
  si,
}) => {
  const hostPage = await harness.openHostPage();
  const closedConnection = hostPage.connection;
  await closedConnection.client.close();

  const openConnection = await hostPage.addConnection();

  await si.focus();
  await si.sidebar.clickSocketLink({
    url: closedConnection.url,
    status: 'Disconnected',
  });

  const payload = 'keep this payload';
  await si.composer.selectDestination('Server');
  await si.composer.selectPayloadType('Text');
  await si.composer.enterPayload(payload);
  await si.composer.submitMessage();
  await si.composer.assertError('Cannot send a message on a closed socket');

  // Clicking the already-selected socket keeps the active error
  await si.sidebar.clickSocketLink({
    url: closedConnection.url,
    status: 'Disconnected',
  });
  await si.composer.assertError('Cannot send a message on a closed socket');

  // Switching to a different socket clears the error while preserving composer values
  await si.sidebar.clickSocketLink({ url: openConnection.url, status: 'Connected' });
  await si.composer.assertNoErrors();
  await si.composer.assertDestination('Server');
  await si.composer.assertPayloadType('Text');
  await si.composer.assertPayload(payload);

  await si.composer.submitMessage();
  await openConnection.server.expectMessages([payload]);
});
