import { harnessExpect, harnessTest } from '../fixtures';

harnessTest('client and server can exchange messages', async ({ harness }) => {
  const hostPage = await harness.openHostPage();
  const { client, server, url } = hostPage.connection;

  harnessExpect(url).toMatch(/^ws:/);

  await client.send('ping');
  await server.expectMessages(['ping']);

  await server.send('pong');
  await client.expectMessages(['pong']);
});
