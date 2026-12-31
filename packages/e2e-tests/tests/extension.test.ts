import { test, expect } from '../fixtures';
import type { TableCloseRow } from '../models/messageTableModel';

test("if page has no websockets, then 'No WebSockets Detected' text displays", async ({
  extension,
}) => {
  await expect(extension.sidebar.header).toBeVisible();
  await expect(extension.sidebar.noWebsocketsText).toBeVisible();
});

test("if page has websockets, but none are selected, then 'Select a WebSocket' text displays", async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await extension.focus();
  await expect(extension.sidebar.header).toBeVisible();
  await expect(extension.sidebar.selectWebsocketText).toBeVisible();
  await expect(
    extension.sidebar.locateSocketLink({ url: connection.url, status: 'Connected' }),
  ).toBeVisible();
});

test('table can capture messages from host page', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping');
  await connection.server.send('pong');

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Connected' });

  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);
  await expect(extension.detail.selectMessageText).toBeVisible();
});

test('selecting a message in the table populates the message detail panel', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  const jsonPayload = JSON.stringify({ greeting: 'hello' });
  await connection.client.send('ping');
  await connection.server.send(jsonPayload);

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Connected' });
  await expect(extension.detail.selectMessageText).toBeVisible();

  await extension.table.selectMessage({
    type: 'message',
    text: 'ping',
    direction: 'outgoing',
  });
  await expect(extension.detail.selectMessageText).not.toBeVisible();
  await extension.detail.assertPayload('ping');

  // Message detail editor is read-only
  await extension.detail.tryTypeInPayload('edited');
  await extension.detail.assertPayload('ping');

  // Selecting another message updates the read-only editor
  await extension.table.selectMessage({
    type: 'message',
    text: jsonPayload,
    direction: 'incoming',
  });
  await extension.detail.assertPayload(jsonPayload);
});

test('toggling between Raw and JSON tabs in message detail formats JSON and persists tab selection', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  const jsonPayload = JSON.stringify({ greeting: 'hello', count: 2 });
  const formattedJsonPayload = JSON.stringify({ greeting: 'hello', count: 2 }, null, 2);

  await connection.client.send('ping');
  await connection.server.send(jsonPayload);

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Connected' });

  // Plain-text payload defaults to Raw with JSON disabled
  await extension.table.selectMessage({
    type: 'message',
    text: 'ping',
    direction: 'outgoing',
  });
  await extension.detail.assertActiveTab('Raw');
  await extension.detail.assertTabDisabled('JSON');
  await extension.detail.assertPayload('ping');

  // JSON payload keeps Raw active initially and enables JSON
  await extension.table.selectMessage({
    type: 'message',
    text: jsonPayload,
    direction: 'incoming',
  });
  await extension.detail.assertActiveTab('Raw');
  await extension.detail.assertTabEnabled('JSON');
  await extension.detail.assertPayload(jsonPayload);

  // Switching to JSON formats the payload and copies formatted text to composer
  await extension.detail.selectTab('JSON');
  await extension.detail.assertActiveTab('JSON');
  await extension.detail.assertPayload(formattedJsonPayload);

  await extension.detail.copyToComposer();
  await extension.composer.assertDestination('Client');
  await extension.composer.assertPayloadType('JSON');
  await extension.composer.assertPayload(formattedJsonPayload);

  // Switching back to a non-JSON message falls back to Raw, then resumes JSON on valid JSON
  await extension.table.selectMessage({
    type: 'message',
    text: 'ping',
    direction: 'outgoing',
  });
  await extension.detail.assertActiveTab('Raw');
  await extension.detail.assertTabDisabled('JSON');
  await extension.detail.assertPayload('ping');

  await extension.table.selectMessage({
    type: 'message',
    text: jsonPayload,
    direction: 'incoming',
  });
  await extension.detail.assertActiveTab('JSON');
  await extension.detail.assertPayload(formattedJsonPayload);
});

test('if the host page sends multiple messages to the server, then the table shows all of them', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping 1');
  await connection.client.send('ping 2');

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Connected' });

  await extension.table.assertMessages([
    { type: 'message', text: 'ping 1', direction: 'outgoing' },
    { type: 'message', text: 'ping 2', direction: 'outgoing' },
  ]);
});

test('if the server sends multiple messages to the host page, then the table shows all of them', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.server.send('pong 1');
  await connection.server.send('pong 2');

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Connected' });

  await extension.table.assertMessages([
    { type: 'message', text: 'pong 1', direction: 'incoming' },
    { type: 'message', text: 'pong 2', direction: 'incoming' },
  ]);
});

test('clearing the table messages', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping');
  await connection.server.send('pong');

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Connected' });

  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);

  await extension.table.clearMessages();
  await extension.table.assertMessages([]);
  await expect(extension.detail.noMessagesCapturedText).toBeVisible();
});

test('using the direction dropdown', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping');
  await connection.server.send('pong');

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Connected' });

  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);

  await extension.table.selectDirectionFilter('Sent');
  await extension.table.assertMessages([{ type: 'message', text: 'ping', direction: 'outgoing' }]);

  await extension.table.selectDirectionFilter('Received');
  await extension.table.assertMessages([{ type: 'message', text: 'pong', direction: 'incoming' }]);

  await extension.table.selectDirectionFilter('All');
  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);
});

test('using the searchbox', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping');
  await connection.server.send('pong');

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Connected' });

  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);

  await extension.table.enterSearchText('ping');
  await extension.table.assertMessages([{ type: 'message', text: 'ping', direction: 'outgoing' }]);

  await extension.table.enterSearchText('pong');
  await extension.table.assertMessages([{ type: 'message', text: 'pong', direction: 'incoming' }]);

  await extension.table.clearSearchText();
  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);
});

test('it shows a close row when the client closes with a code and reason', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.close({ code: 4001, reason: 'session expired' });

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Disconnected' });

  await extension.table.assertMessages([
    { type: 'close', text: 'Connection Closed: 4001 — session expired' },
  ]);
  await expect(extension.detail.connectionClosedText).toBeVisible();
});

test('it shows a close row when the client closes without a code', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.close();

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Disconnected' });

  await extension.table.assertMessages([
    { type: 'close', text: 'Connection Closed: 1005 No Status Received' },
  ]);
});

test('it shows a close row when the server closes with a standard code', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.server.close({ code: 1000 });

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Disconnected' });

  await extension.table.assertMessages([
    { type: 'close', text: 'Connection Closed: 1000 Normal Closure' },
  ]);
});

test('it adds a close row after the messages when the selected socket closes', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Connected' });

  await connection.client.send('ping');
  await connection.server.send('pong');

  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
  ]);

  await connection.server.close({ code: 4000, reason: 'server shutting down' });

  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
    { type: 'close', text: 'Connection Closed: 4000 — server shutting down' },
  ]);
});

test('open sockets have no close row', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Connected' });
  await extension.table.assertMessages([]);

  await connection.client.send('ping');

  await extension.table.assertMessages([{ type: 'message', text: 'ping', direction: 'outgoing' }]);
});

test('the searchbox matches against the close row text', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping');
  await connection.server.send('pong');
  await connection.server.close({ code: 1000, reason: 'session expired' });

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Disconnected' });

  const closeRow: TableCloseRow = {
    type: 'close',
    text: 'Connection Closed: 1000 Normal Closure — session expired',
  };

  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
    closeRow,
  ]);

  // matches the "Connection Closed" prefix (case-insensitive)
  await extension.table.enterSearchText('closed');
  await extension.table.assertMessages([closeRow]);

  // matches the close code
  await extension.table.enterSearchText('1000');
  await extension.table.assertMessages([closeRow]);

  // matches the close code label (case-insensitive)
  await extension.table.enterSearchText('normal');
  await extension.table.assertMessages([closeRow]);

  // matches the close reason
  await extension.table.enterSearchText('expired');
  await extension.table.assertMessages([closeRow]);

  // search that only matches a message hides the close row
  await extension.table.enterSearchText('ping');
  await extension.table.assertMessages([{ type: 'message', text: 'ping', direction: 'outgoing' }]);

  // search that matches nothing hides every row
  await extension.table.enterSearchText('no match');
  await extension.table.assertMessages([]);

  await extension.table.clearSearchText();
  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
    closeRow,
  ]);
});

test('the direction dropdown does not hide the close row', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping');
  await connection.server.send('pong');
  await connection.server.close({ code: 1000 });

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Disconnected' });

  const closeRow: TableCloseRow = { type: 'close', text: 'Connection Closed: 1000 Normal Closure' };

  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
    closeRow,
  ]);

  await extension.table.selectDirectionFilter('Sent');
  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    closeRow,
  ]);

  await extension.table.selectDirectionFilter('Received');
  await extension.table.assertMessages([
    { type: 'message', text: 'pong', direction: 'incoming' },
    closeRow,
  ]);

  // 'n' matches both 'ping' and 'pong', but only 'pong' should be in the table
  //  because the direction filter is set to 'Received'
  await extension.table.enterSearchText('n');
  await extension.table.assertMessages([
    { type: 'message', text: 'pong', direction: 'incoming' },
    closeRow,
  ]);

  await extension.table.enterSearchText('pong');
  await extension.table.assertMessages([{ type: 'message', text: 'pong', direction: 'incoming' }]);

  await extension.table.enterSearchText('normal');
  await extension.table.assertMessages([closeRow]);

  await extension.table.clearSearchText();
  await extension.table.selectDirectionFilter('All');
  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'message', text: 'pong', direction: 'incoming' },
    closeRow,
  ]);
});

test('clearing the table keeps the close row', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.send('ping');
  await connection.server.close({ code: 1000 });
  await extension.focus();

  await extension.sidebar.selectSocket({ url: connection.url, status: 'Disconnected' });

  const closeRow: TableCloseRow = { type: 'close', text: 'Connection Closed: 1000 Normal Closure' };
  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    closeRow,
  ]);

  await extension.table.clearMessages();
  await extension.table.assertMessages([closeRow]);
  await expect(extension.detail.connectionClosedText).toBeVisible();
});

test('pausing capture does not hide the close row', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Connected' });

  await connection.client.send('ping');
  await extension.table.assertMessages([{ type: 'message', text: 'ping', direction: 'outgoing' }]);

  await extension.table.pauseCapture();
  await connection.server.close({ code: 1000 });

  await extension.table.assertMessages([
    { type: 'message', text: 'ping', direction: 'outgoing' },
    { type: 'close', text: 'Connection Closed: 1000 Normal Closure' },
  ]);
});

test('a selected socket that closes before any messages shows only the close row', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Connected' });
  await extension.table.assertMessages([]);
  await expect(extension.detail.noMessagesCapturedText).toBeVisible();

  await connection.client.close({ code: 1000 });

  await extension.table.assertMessages([
    { type: 'close', text: 'Connection Closed: 1000 Normal Closure' },
  ]);
  await expect(extension.detail.connectionClosedText).toBeVisible();
});
