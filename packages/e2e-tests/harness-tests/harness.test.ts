import { expect, test } from '../harnessFixtures';

// These tests validate the harness itself

test('client and server can exchange messages', async ({ harness }) => {
  const hostPage = await harness.openHostPage();
  const { client, server, url } = hostPage.connection;

  expect(url).toMatch(/^ws:/);

  await client.send('ping');
  await server.expectMessages(['ping']);

  await server.send('pong');
  await client.expectMessages(['pong']);
});
