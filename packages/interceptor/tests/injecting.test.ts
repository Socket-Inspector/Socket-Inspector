import { expect, type HarnessWindow, test } from './harness';
import type {
  ClientSocket,
  OpenSocketOptions,
  ServerSocket,
  TestClient,
  TestInterceptedSocket,
  TestInterceptor,
  TestServer,
} from './harness';

type OpenSocketArgs = {
  client: TestClient;
  server: TestServer;
  interceptor: TestInterceptor;
  options?: OpenSocketOptions;
};

type OpenedSocket = {
  clientSocket: ClientSocket;
  serverSocket: ServerSocket;
  intercepted: TestInterceptedSocket;
};

async function openSocket({
  client,
  server,
  interceptor,
  options,
}: OpenSocketArgs): Promise<OpenedSocket> {
  const clientSocket = await client.openSocket(server.getWsUrl('/'), options);
  const intercepted = await interceptor.waitForSocket();
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();
  return { clientSocket, serverSocket, intercepted };
}

test('sendToServer reaches the server without onMessage, even while blocking', async ({
  client,
  server,
  interceptor,
}) => {
  const { serverSocket, intercepted } = await openSocket({ client, server, interceptor });
  await intercepted.setBlocking(true);

  expect(await intercepted.sendToServer('injected')).toEqual({ ok: true });
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'injected' });
  for (const as of ['arraybuffer', 'typedarray', 'dataview', 'blob'] as const) {
    expect(await intercepted.sendToServer({ bytes: [as.length, 0, 255], as })).toEqual({
      ok: true,
    });
    expect(await serverSocket.waitForMessage()).toEqual({
      type: 'binary',
      data: [as.length, 0, 255],
    });
  }
  // The harness fails the test if `onMessage` saw any of these.
});

test('sendToClient reaches the page without onMessage, even while blocking', async ({
  client,
  server,
  interceptor,
}) => {
  const { clientSocket, intercepted } = await openSocket({ client, server, interceptor });
  await intercepted.setBlocking(true);

  expect(await intercepted.sendToClient('injected')).toEqual({ ok: true });
  expect(await clientSocket.waitForMessage()).toEqual({ type: 'text', data: 'injected' });
  expect(await intercepted.sendToClient([1, 2, 3])).toEqual({ ok: true });
  expect(await clientSocket.waitForMessage()).toEqual({
    type: 'binary',
    data: [1, 2, 3],
    binaryType: 'blob',
  });
});

test("sendToClient delivers binary as the page's binaryType asks", async ({
  client,
  server,
  interceptor,
}) => {
  const { clientSocket, intercepted } = await openSocket({
    client,
    server,
    interceptor,
    options: { binaryType: 'arraybuffer' },
  });
  expect(await intercepted.sendToClient([4, 5])).toEqual({ ok: true });
  expect(await clientSocket.waitForMessage()).toEqual({
    type: 'binary',
    data: [4, 5],
    binaryType: 'arraybuffer',
  });
});

test('an injected message looks like a server message, except it is untrusted', async ({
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
    const events: unknown[] = [];
    (window as unknown as { messageEvents: unknown[] }).messageEvents = events;
    ws.addEventListener('message', (event) => {
      events.push({
        isMessageEvent: event instanceof MessageEvent,
        isTrusted: event.isTrusted,
        origin: event.origin,
        lastEventId: event.lastEventId,
        source: event.source,
        ports: event.ports.length,
        bubbles: event.bubbles,
        cancelable: event.cancelable,
        target: event.target === ws,
      });
    });
  });

  serverSocket.send('real');
  expect(await clientSocket.waitForMessage()).toEqual({ type: 'text', data: 'real' });
  expect(await intercepted.waitForMessage()).toMatchObject({ data: 'real' });
  expect(await intercepted.sendToClient('injected')).toEqual({ ok: true });
  expect(await clientSocket.waitForMessage()).toEqual({ type: 'text', data: 'injected' });

  const [real, injected] = await socket.evaluate(
    () => (window as unknown as { messageEvents: unknown[] }).messageEvents,
  );
  expect(real).toMatchObject({ isTrusted: true, origin: new URL(server.getWsUrl('/')).origin });
  expect(injected).toEqual({ ...(real as object), isTrusted: false });
});

test('sendToClient copies the ArrayBuffer it is given', async ({ client, server, interceptor }) => {
  const { clientSocket, intercepted } = await openSocket({
    client,
    server,
    interceptor,
    options: { binaryType: 'arraybuffer' },
  });
  const result = await interceptor.evaluate((consumer, id) => {
    const ws = (window as unknown as HarnessWindow).__harnessSockets?.get(0);
    let received: unknown;
    ws?.addEventListener(
      'message',
      (event) => {
        received = event.data;
      },
      { once: true },
    );
    const buffer = new Uint8Array([1, 2, 3]).buffer;
    const sendResult = consumer.sockets[id]?.sendToClient(buffer);
    new Uint8Array(buffer)[0] = 99;
    return {
      sendResult,
      isSameBuffer: received === buffer,
      bytes: [...new Uint8Array(received as ArrayBuffer)],
    };
  }, intercepted.id);
  expect(result).toEqual({ sendResult: { ok: true }, isSameBuffer: false, bytes: [1, 2, 3] });
  expect(await clientSocket.waitForMessage()).toEqual({
    type: 'binary',
    data: [1, 2, 3],
    binaryType: 'arraybuffer',
  });
});

test('sendToClient throws for data that is not a string or an ArrayBuffer', async ({
  client,
  server,
  interceptor,
}) => {
  const { intercepted } = await openSocket({ client, server, interceptor });
  const error = await interceptor.evaluate((consumer, id) => {
    try {
      consumer.sockets[id]?.sendToClient(new Blob(['blob']) as never);
      return 'no error';
    } catch (caught) {
      return (caught as Error).name;
    }
  }, intercepted.id);
  expect(error).toBe('TypeError');
  // The harness fails the test if the page got anything.
});

test('injecting fails safely unless the socket is open', async ({
  client,
  server,
  interceptor,
}) => {
  const handshake = server.holdNextHandshake();
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  const notOpen = { ok: false, error: 'NOT_OPEN' };
  expect(await intercepted.sendToServer('while connecting')).toEqual(notOpen);
  expect(await intercepted.sendToClient('while connecting')).toEqual(notOpen);

  handshake.release();
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();
  // Run in the same task: on loopback the close handshake finishes almost at once.
  const pageSocket = await clientSocket.getHandle();
  const whileClosing = await pageSocket.evaluate((ws, id) => {
    const socket = (window as unknown as HarnessWindow).__harnessConsumer?.sockets[id];
    ws.close();
    return {
      readyState: socket?.readyState,
      toServer: socket?.sendToServer('while closing'),
      toClient: socket?.sendToClient('while closing'),
    };
  }, intercepted.id);
  expect(whileClosing).toEqual({ readyState: 2, toServer: notOpen, toClient: notOpen });

  await serverSocket.waitForClose();
  await clientSocket.waitForClose();
  await intercepted.waitForClose();
  expect(await intercepted.sendToServer('after close')).toEqual(notOpen);
  expect(await intercepted.sendToClient('after close')).toEqual(notOpen);
  // The harness fails the test if the page or the server got anything.
});

test('a callback can inject on its own socket without recursing', async ({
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
    consumer.hooks.onMessage = (socket, message) => {
      if (message.type !== 'text') {
        return;
      }
      if (message.direction === 'client-to-server') {
        socket.sendToServer(`echo: ${message.data}`);
      } else {
        socket.sendToClient(`echo: ${message.data}`);
      }
    };
  }, undefined);

  await clientSocket.send('ping');
  expect(await intercepted.waitForMessage()).toMatchObject({ data: 'ping' });
  // The injection runs inside `onMessage`, before the page's own message goes out.
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'echo: ping' });
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'ping' });

  serverSocket.send('pong');
  expect(await intercepted.waitForMessage()).toMatchObject({ data: 'pong' });
  // Likewise, the injection reaches the page before the message being processed.
  expect(await clientSocket.waitForMessage()).toEqual({ type: 'text', data: 'echo: pong' });
  expect(await clientSocket.waitForMessage()).toEqual({ type: 'text', data: 'pong' });
});

test('sendToClient delivers a detached ArrayBuffer as an empty message', async ({
  client,
  server,
  interceptor,
}) => {
  const { clientSocket, intercepted } = await openSocket({
    client,
    server,
    interceptor,
    options: { binaryType: 'arraybuffer' },
  });
  const result = await interceptor.evaluate((consumer, id) => {
    const buffer = new ArrayBuffer(4);
    structuredClone(buffer, { transfer: [buffer] });
    try {
      return consumer.sockets[id]?.sendToClient(buffer);
    } catch (caught) {
      return `${(caught as Error).name}: ${(caught as Error).message}`;
    }
  }, intercepted.id);
  // A detached buffer is still an `ArrayBuffer`, just an empty one.
  expect(result).toEqual({ ok: true });
  expect(await clientSocket.waitForMessage()).toEqual({
    type: 'binary',
    data: [],
    binaryType: 'arraybuffer',
  });
});
