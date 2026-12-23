import { expect, test } from '../harnessFixtures';

/** These tests validate the harness itself, in isolation from the extension */

test('client and server can exchange messages', async ({ harness }) => {
  const hostPage = await harness.openHostPage();
  const { client, server, url } = hostPage.connection;

  expect(url).toMatch(/^ws:/);

  await client.send('ping');
  await server.expectMessages(['ping']);

  await server.send('pong');
  await client.expectMessages(['pong']);
});

test('client and server can close a connection with a code and reason', async ({ harness }) => {
  const hostPage = await harness.openHostPage();
  const firstConnection = hostPage.connection;
  const secondConnection = await hostPage.addConnection();

  await firstConnection.client.close({ code: 4001, reason: 'client done' });
  await firstConnection.server.expectClosed({ code: 4001, reason: 'client done' });
  await firstConnection.client.expectClosed({ code: 4001, reason: 'client done' });

  await secondConnection.server.close({ code: 4002, reason: 'server done' });
  await secondConnection.client.expectClosed({ code: 4002, reason: 'server done' });
  await secondConnection.server.expectClosed({ code: 4002, reason: 'server done' });
});

test('client and server can close without a code or reason', async ({ harness }) => {
  const hostPage = await harness.openHostPage();
  const clientNoCode = hostPage.connection;
  const serverNoCode = await hostPage.addConnection();
  const clientCodeOnly = await hostPage.addConnection();
  const serverCodeOnly = await hostPage.addConnection();

  await clientNoCode.client.close();
  await clientNoCode.server.expectClosed({ code: 1005, reason: '' });
  await clientNoCode.client.expectClosed({ code: 1005, reason: '' });

  await serverNoCode.server.close();
  await serverNoCode.client.expectClosed({ code: 1005, reason: '' });
  await serverNoCode.server.expectClosed({ code: 1005, reason: '' });

  await clientCodeOnly.client.close({ code: 4001 });
  await clientCodeOnly.server.expectClosed({ code: 4001, reason: '' });
  await clientCodeOnly.client.expectClosed({ code: 4001, reason: '' });

  await serverCodeOnly.server.close({ code: 1000 });
  await serverCodeOnly.client.expectClosed({ code: 1000, reason: '' });
  await serverCodeOnly.server.expectClosed({ code: 1000, reason: '' });
});

test('messages sent immediately before closing are delivered before the close frame', async ({
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const clientClosing = hostPage.connection;
  const serverClosing = await hostPage.addConnection();

  await clientClosing.client.send('ping 1');
  await clientClosing.client.send('ping 2');
  await clientClosing.client.close({ code: 1000 });
  await clientClosing.server.expectMessages(['ping 1', 'ping 2']);
  await clientClosing.server.expectClosed({ code: 1000, reason: '' });

  await serverClosing.server.send('pong 1');
  await serverClosing.server.send('pong 2');
  await serverClosing.server.close({ code: 1000, reason: 'done' });
  await serverClosing.client.expectMessages(['pong 1', 'pong 2']);
  await serverClosing.client.expectClosed({ code: 1000, reason: 'done' });
});

test('sending or closing on a closed endpoint throws', async ({ harness }) => {
  const hostPage = await harness.openHostPage();
  const { client, server } = hostPage.connection;

  await client.close();
  await expect(client.send('after close')).rejects.toThrow(/is closed/);
  await expect(client.close()).rejects.toThrow(/is closed/);

  await server.expectClosed();
  await expect(server.send('after close')).rejects.toThrow(/is closed/);
  await expect(server.close()).rejects.toThrow(/is closed/);
});

test('addConnection opens an independent connection', async ({ harness }) => {
  const hostPage = await harness.openHostPage();
  const initial = hostPage.connection;
  const added = await hostPage.addConnection();

  expect(added.url).toMatch(/^ws:/);
  expect(added.url).not.toBe(initial.url);

  await initial.client.send('from initial');
  await added.client.send('from added');
  await initial.server.expectMessages(['from initial']);
  await added.server.expectMessages(['from added']);

  await initial.server.send('to initial');
  await added.server.send('to added');
  await initial.client.expectMessages(['to initial']);
  await added.client.expectMessages(['to added']);

  await initial.client.close();
  await initial.server.expectClosed();

  await added.client.send('still open');
  await added.server.expectMessages(['from added', 'still open']);
});

test('addRejectedConnection handles a rejected handshake', async ({ harness }) => {
  const hostPage = await harness.openHostPage();
  const rejected = await hostPage.addRejectedConnection();

  expect(rejected.url).toMatch(/^ws:/);
  expect(rejected.url).not.toBe(hostPage.connection.url);

  await hostPage.connection.client.send('still works');
  await hostPage.connection.server.expectMessages(['still works']);
});

test('refreshPage replaces the initial connection', async ({ harness }) => {
  const hostPage = await harness.openHostPage();
  const initial = hostPage.connection;

  await hostPage.refreshPage();
  const refreshed = hostPage.connection;

  await initial.server.expectClosed();
  expect(refreshed.url).toMatch(/^ws:/);
  expect(refreshed.url).not.toBe(initial.url);

  await refreshed.client.send('ping');
  await refreshed.server.expectMessages(['ping']);
  await refreshed.server.send('pong');
  await refreshed.client.expectMessages(['pong']);
});

test('client.replyOnMessage replies only to matching messages', async ({ harness }) => {
  const hostPage = await harness.openHostPage();
  const { client, server } = hostPage.connection;

  await client.replyOnMessage({ when: 'ping', reply: 'pong' });

  await server.send('ignore');
  await server.send('ping');

  await client.expectMessages(['ignore', 'ping']);
  await server.expectMessages(['pong']);
});

test('expectMessagesToStay passes when quiet and fails if a new message arrives', async ({
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const { client, server } = hostPage.connection;

  await client.send('first');
  await server.expectMessages(['first']);
  await server.expectMessagesToStay(['first']);

  // delay the send so that a shortened wait window would miss it
  await Promise.all([
    expect(server.expectMessagesToStay(['first'])).rejects.toThrow(),
    sleep(150).then(async () => client.send('second')),
  ]);
});

test('expectMessages fails when received messages differ', async ({ harness }) => {
  const hostPage = await harness.openHostPage();
  const { client, server } = hostPage.connection;

  await client.send('first');
  await client.send('second');
  await server.expectMessages(['first', 'second']);

  await Promise.all([
    expect(server.expectMessages(['first'])).rejects.toThrow(),
    expect(server.expectMessages(['second', 'first'])).rejects.toThrow(),
    expect(server.expectMessages(['first', 'other'])).rejects.toThrow(),
  ]);
});

test('expectClosed fails when not closed or the close frame differs', async ({ harness }) => {
  const hostPage = await harness.openHostPage();
  const { client, server } = hostPage.connection;

  await expect(server.expectClosed()).rejects.toThrow();

  await client.close({ code: 4001, reason: 'client done' });
  await server.expectClosed({ code: 4001, reason: 'client done' });

  await Promise.all([
    expect(server.expectClosed({ code: 4002 })).rejects.toThrow(),
    expect(server.expectClosed({ reason: 'other' })).rejects.toThrow(),
  ]);
});

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
