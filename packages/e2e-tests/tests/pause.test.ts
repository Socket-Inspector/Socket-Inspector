import { test } from '../fixtures';

test('using the pause function', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await extension.focus();
  await extension.sidebar.selectSocket({ url: connection.url, status: 'Connected' });

  // these "expectMessages" calls check that the extension doesn't block messages while capture is running.
  await connection.client.send('ping 1');
  await connection.server.expectMessages(['ping 1']);
  await connection.server.send('pong 1');
  await connection.client.expectMessages(['pong 1']);

  await extension.table.assertMessages([
    { type: 'message', text: 'ping 1', direction: 'outgoing' },
    { type: 'message', text: 'pong 1', direction: 'incoming' },
  ]);

  await extension.table.clearMessages();
  await extension.table.assertMessages([]);

  await extension.table.pauseCapture();
  await connection.client.send('ping 2');
  await connection.server.send('pong 2');

  await Promise.all([
    connection.server.expectMessagesToStay(['ping 1']),
    connection.client.expectMessagesToStay(['pong 1']),
  ]);
  await extension.table.assertMessages([]);

  await extension.table.resumeCapture();
  await connection.client.send('ping 3');
  await connection.server.expectMessages(['ping 1', 'ping 3']);
  await connection.server.send('pong 3');
  await connection.client.expectMessages(['pong 1', 'pong 3']);

  await extension.table.assertMessages([
    { type: 'message', text: 'ping 3', direction: 'outgoing' },
    { type: 'message', text: 'pong 3', direction: 'incoming' },
  ]);
});
