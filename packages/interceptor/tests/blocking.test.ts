import { expect, type HarnessWindow, type TestInterceptedSocket, test } from './harness';
import type {
  ClientSocket,
  ServerSocket,
  TestClient,
  TestInterceptor,
  TestServer,
} from './harness';

type OpenSocketArgs = {
  client: TestClient;
  server: TestServer;
  interceptor: TestInterceptor;
};

type OpenedSocket = {
  clientSocket: ClientSocket;
  serverSocket: ServerSocket;
  intercepted: TestInterceptedSocket;
};

async function openSocket({ client, server, interceptor }: OpenSocketArgs): Promise<OpenedSocket> {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();
  return { clientSocket, serverSocket, intercepted };
}

test('a blocked page message never reaches the server and is not replayed', async ({
  client,
  server,
  interceptor,
}) => {
  const { clientSocket, serverSocket, intercepted } = await openSocket({
    client,
    server,
    interceptor,
  });

  await intercepted.setBlocking(true);
  await clientSocket.send('blocked');
  // The consumer still sees what it blocks.
  expect(await intercepted.waitForMessage()).toEqual({
    direction: 'client-to-server',
    type: 'text',
    data: 'blocked',
  });

  await intercepted.setBlocking(false);
  await clientSocket.send('passed');
  expect(await intercepted.waitForMessage()).toEqual({
    direction: 'client-to-server',
    type: 'text',
    data: 'passed',
  });
  // The first message the server gets is the one sent after unblocking.
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'passed' });
});

test('a blocked server message reaches neither page listeners nor onmessage', async ({
  client,
  server,
  interceptor,
}) => {
  const { clientSocket, serverSocket, intercepted } = await openSocket({
    client,
    server,
    interceptor,
  });
  const socket = await clientSocket.getHandle();
  await socket.evaluate((ws) => {
    const harnessWindow = window as unknown as HarnessWindow & { onmessageData?: unknown[] };
    harnessWindow.onmessageData = [];
    ws.onmessage = (event) => {
      harnessWindow.onmessageData?.push(event.data);
    };
  });

  await intercepted.setBlocking(true);
  serverSocket.send('blocked');
  expect(await intercepted.waitForMessage()).toEqual({
    direction: 'server-to-client',
    type: 'text',
    data: 'blocked',
  });

  await intercepted.setBlocking(false);
  serverSocket.send('passed');
  expect(await intercepted.waitForMessage()).toEqual({
    direction: 'server-to-client',
    type: 'text',
    data: 'passed',
  });
  expect(await clientSocket.waitForMessage()).toEqual({ type: 'text', data: 'passed' });
  const onmessageData = await socket.evaluate(
    () => (window as unknown as { onmessageData: unknown[] }).onmessageData,
  );
  expect(onmessageData).toEqual(['passed']);
});

test('blocking covers binary messages in both directions', async ({
  client,
  server,
  interceptor,
}) => {
  const { clientSocket, serverSocket, intercepted } = await openSocket({
    client,
    server,
    interceptor,
  });

  await intercepted.setBlocking(true);
  await clientSocket.send({ bytes: [1, 2], as: 'arraybuffer' });
  expect(await intercepted.waitForMessage()).toEqual({
    direction: 'client-to-server',
    type: 'binary',
    byteLength: 2,
  });
  serverSocket.send([3, 4, 5]);
  expect(await intercepted.waitForMessage()).toEqual({
    direction: 'server-to-client',
    type: 'binary',
    byteLength: 3,
  });

  await intercepted.setBlocking(false);
  await clientSocket.send('after');
  serverSocket.send('after');
  expect(await intercepted.waitForMessage()).toMatchObject({ data: 'after' });
  expect(await intercepted.waitForMessage()).toMatchObject({ data: 'after' });
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'after' });
  expect(await clientSocket.waitForMessage()).toEqual({ type: 'text', data: 'after' });
});

test('blocking one socket leaves the others alone', async ({ client, server, interceptor }) => {
  const blocked = await openSocket({ client, server, interceptor });
  const open = await openSocket({ client, server, interceptor });

  await blocked.intercepted.setBlocking(true);
  await blocked.clientSocket.send('blocked');
  await open.clientSocket.send('passed');
  expect(await blocked.intercepted.waitForMessage()).toMatchObject({ data: 'blocked' });
  expect(await open.intercepted.waitForMessage()).toMatchObject({ data: 'passed' });
  expect(await open.serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'passed' });

  // Messages on one socket arrive in order, so a leaked 'blocked' would arrive first.
  await blocked.intercepted.setBlocking(false);
  await blocked.clientSocket.send('after');
  expect(await blocked.intercepted.waitForMessage()).toMatchObject({ data: 'after' });
  expect(await blocked.serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'after' });
});

test("only exactly 'block' blocks; any other decision passes", async ({
  client,
  server,
  interceptor,
}) => {
  const { clientSocket, serverSocket, intercepted } = await openSocket({
    client,
    server,
    interceptor,
  });
  await interceptor.evaluate((consumer) => {
    const decisions: Record<string, unknown> = {
      upper: 'BLOCK',
      true: true,
      object: { decision: 'block' },
      null: null,
      block: 'block',
    };
    consumer.hooks.onMessage = (_socket, message) =>
      message.type === 'text' ? decisions[message.data] : undefined;
  }, undefined);

  // The hook returns `undefined` for 'after', so the harness passes it.
  for (const data of ['upper', 'true', 'object', 'null', 'block', 'after']) {
    await clientSocket.send(data);
    expect(await intercepted.waitForMessage()).toMatchObject({ data });
  }
  // Messages arrive in order, so a leaked 'block' would arrive before 'after'.
  for (const data of ['upper', 'true', 'object', 'null', 'after']) {
    expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data });
  }
});

test('blocking a send that native send rejects still throws to the page', async ({
  client,
  server,
  interceptor,
}) => {
  const { clientSocket, serverSocket, intercepted } = await openSocket({
    client,
    server,
    interceptor,
  });
  await intercepted.setBlocking(true);
  const error = await (
    await clientSocket.getHandle()
  ).evaluate((ws) => {
    try {
      ws.send(new ArrayBuffer(4, { maxByteLength: 8 }));
      return 'no error';
    } catch (caught) {
      return `${(caught as Error).name}: ${(caught as Error).message}`;
    }
  });
  expect(error).toBe(
    "TypeError: Failed to execute 'send' on 'WebSocket': The provided ArrayBuffer value must not be resizable.",
  );
  await intercepted.setBlocking(false);
  await clientSocket.send('after');
  // The first message the consumer sees is the one sent after the failed send.
  expect(await intercepted.waitForMessage()).toMatchObject({ type: 'text', data: 'after' });
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'after' });
});
