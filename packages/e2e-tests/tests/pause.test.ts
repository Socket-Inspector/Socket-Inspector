import { test } from '../fixtures';

test('using the pause function', async ({ harness, si }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await si.focus();
  await si.sidebar.clickSocketLink({ url: connection.url, status: 'Connected' });

  await connection.client.send('ping 1');
  await connection.server.expectMessages(['ping 1']);
  await connection.server.send('pong 1');
  await connection.client.expectMessages(['pong 1']);

  await si.table.assertMessages([
    { type: 'message', text: 'ping 1', direction: 'outgoing' },
    { type: 'message', text: 'pong 1', direction: 'incoming' },
  ]);

  await si.table.clearMessages();
  await si.table.assertMessages([]);

  await si.table.togglePauseCapture();
  await connection.client.send('ping 2');
  await connection.server.send('pong 2');

  await Promise.all([
    connection.server.expectMessagesToStay(['ping 1']),
    connection.client.expectMessagesToStay(['pong 1']),
  ]);
  await si.table.assertMessages([]);

  await si.table.togglePauseCapture();
  await connection.client.send('ping 3');
  await connection.server.expectMessages(['ping 1', 'ping 3']);
  await connection.server.send('pong 3');
  await connection.client.expectMessages(['pong 1', 'pong 3']);

  await si.table.assertMessages([
    { type: 'message', text: 'ping 3', direction: 'outgoing' },
    { type: 'message', text: 'pong 3', direction: 'incoming' },
  ]);
});
