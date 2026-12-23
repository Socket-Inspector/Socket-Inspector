import { test, expect } from '../fixtures';
import type { TableMessage } from '../models/messageTableModel';

test('it can select an open socket from the sidebar', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;
  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Connected' });
  await extension.sidebar.assertSockets([{ url: connection.url, status: 'Connected' }]);
  await extension.table.assertMessages([]);
  await expect(extension.detail.noMessagesCapturedText).toBeVisible();
});

test('it can select a socket closed by the client from the sidebar', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.close();
  await connection.server.expectClosed();

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Disconnected' });
  await extension.sidebar.assertSockets([{ url: connection.url, status: 'Disconnected' }]);
});

test('it can select a socket closed by the server from the sidebar', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.server.close({ code: 4000, reason: 'server shutting down' });
  await connection.client.expectClosed({ code: 4000, reason: 'server shutting down' });

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Disconnected' });
  await extension.sidebar.assertSockets([{ url: connection.url, status: 'Disconnected' }]);
});

test('it can select a socket closed by the client with a code and no reason', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.client.close({ code: 4000 });
  await connection.server.expectClosed({ code: 4000, reason: '' });

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Disconnected' });
  await extension.sidebar.assertSockets([{ url: connection.url, status: 'Disconnected' }]);
});

test('it can select a socket closed by the server with a code and no reason', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await connection.server.close({ code: 4000 });
  await connection.client.expectClosed({ code: 4000, reason: '' });

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Disconnected' });
  await extension.sidebar.assertSockets([{ url: connection.url, status: 'Disconnected' }]);
});

test('closing a socket from the client and opening a new one', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();

  const initialConnection = hostPage.connection;
  await initialConnection.client.send('old_ping');
  await initialConnection.server.expectMessages(['old_ping']);
  await initialConnection.server.send('old_pong');
  await initialConnection.client.expectMessages(['old_pong']);

  await extension.focus();
  await extension.sidebar.selectSocket({ url: initialConnection.url, status: 'Connected' });
  await extension.table.assertMessages([
    { type: 'message', text: 'old_ping', direction: 'outgoing' },
    { type: 'message', text: 'old_pong', direction: 'incoming' },
  ]);

  await initialConnection.client.close();
  await initialConnection.server.expectClosed();
  await extension.sidebar.assertSockets([{ url: initialConnection.url, status: 'Disconnected' }]);

  const newConnection = await hostPage.addConnection();
  await newConnection.client.send('new_ping');
  await newConnection.server.expectMessages(['new_ping']);
  await newConnection.server.send('new_pong');
  await newConnection.client.expectMessages(['new_pong']);

  await extension.sidebar.assertSockets([
    { url: initialConnection.url, status: 'Disconnected' },
    { url: newConnection.url, status: 'Connected' },
  ]);
  await extension.table.assertMessages([
    { type: 'message', text: 'old_ping', direction: 'outgoing' },
    { type: 'message', text: 'old_pong', direction: 'incoming' },
    { type: 'close', text: 'Connection Closed: 1005 No Status Received' },
  ]);

  await extension.sidebar.selectSocket({ url: newConnection.url, status: 'Connected' });
  await extension.table.assertMessages([
    { type: 'message', text: 'new_ping', direction: 'outgoing' },
    { type: 'message', text: 'new_pong', direction: 'incoming' },
  ]);
});

test('closing a socket from the server and opening a new one', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const initialConnection = hostPage.connection;

  await initialConnection.client.send('old_ping');
  await initialConnection.server.expectMessages(['old_ping']);
  await initialConnection.server.send('old_pong');
  await initialConnection.client.expectMessages(['old_pong']);

  await extension.focus();
  await extension.sidebar.selectSocket({ url: initialConnection.url, status: 'Connected' });
  await extension.table.assertMessages([
    { type: 'message', text: 'old_ping', direction: 'outgoing' },
    { type: 'message', text: 'old_pong', direction: 'incoming' },
  ]);

  await initialConnection.server.close({ code: 4000, reason: 'server_shutting_down' });
  await initialConnection.client.expectClosed({ code: 4000, reason: 'server_shutting_down' });
  await extension.sidebar.assertSockets([{ url: initialConnection.url, status: 'Disconnected' }]);

  const newConnection = await hostPage.addConnection();
  await newConnection.client.send('new_ping');
  await newConnection.server.expectMessages(['new_ping']);
  await newConnection.server.send('new_pong');
  await newConnection.client.expectMessages(['new_pong']);

  await extension.sidebar.assertSockets([
    { url: initialConnection.url, status: 'Disconnected' },
    { url: newConnection.url, status: 'Connected' },
  ]);
  await extension.table.assertMessages([
    { type: 'message', text: 'old_ping', direction: 'outgoing' },
    { type: 'message', text: 'old_pong', direction: 'incoming' },
    { type: 'close', text: 'Connection Closed: 4000 — server_shutting_down' },
  ]);

  await extension.sidebar.selectSocket({ url: newConnection.url, status: 'Connected' });
  await extension.table.assertMessages([
    { type: 'message', text: 'new_ping', direction: 'outgoing' },
    { type: 'message', text: 'new_pong', direction: 'incoming' },
  ]);
});

test('it clears the old connections when host page is refreshed', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const initialConnection = hostPage.connection;

  await extension.focus();
  await extension.sidebar.assertSockets([{ url: initialConnection.url, status: 'Connected' }]);

  await hostPage.refreshPage();
  const newConnection = hostPage.connection;

  await initialConnection.server.expectClosed();
  await extension.sidebar.assertSockets([{ url: newConnection.url, status: 'Connected' }]);
});

test('selecting a message and then switching sockets clears the message selection', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const firstConnection = hostPage.connection;
  await firstConnection.client.send('first_ping');

  const secondConnection = await hostPage.addConnection();
  await secondConnection.client.send('second_ping');

  await extension.focus();

  // select a message on the first socket
  await extension.sidebar.selectSocket({ url: firstConnection.url, status: 'Connected' });
  const firstPing: TableMessage = { type: 'message', text: 'first_ping', direction: 'outgoing' };
  await extension.table.selectMessage(firstPing);
  await expect(extension.table.locateMessage(firstPing)).toHaveAttribute('aria-selected', 'true');
  await expect(extension.detail.selectMessageText).not.toBeVisible();

  // switch to the second socket: no message is selected
  await extension.sidebar.selectSocket({ url: secondConnection.url, status: 'Connected' });
  await extension.table.assertMessages([
    { type: 'message', text: 'second_ping', direction: 'outgoing' },
  ]);
  await expect(extension.table.selectedRows).toHaveCount(0);
  await expect(extension.detail.selectMessageText).toBeVisible();

  // switch back to the first socket: previous message selection remains cleared
  await extension.sidebar.selectSocket({ url: firstConnection.url, status: 'Connected' });
  await extension.table.assertMessages([firstPing]);
  await expect(extension.table.selectedRows).toHaveCount(0);
  await expect(extension.detail.selectMessageText).toBeVisible();
});
