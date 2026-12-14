import { expect, type HarnessWindow, test } from './harness';
import type {
  ClientSocket,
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

test('close with the defaults sends 1000 and no reason to both sides', async ({
  client,
  server,
  interceptor,
}) => {
  const { clientSocket, serverSocket, intercepted } = await openSocket({
    client,
    server,
    interceptor,
  });
  // Read in the same task: on loopback the close handshake finishes almost at once.
  const { result, readyState } = await interceptor.evaluate((consumer, id) => {
    const socket = consumer.sockets[id];
    return { result: socket?.close(), readyState: socket?.readyState };
  }, intercepted.id);
  expect(result).toEqual({ ok: true });
  expect(readyState).toBe(2);
  expect(await serverSocket.waitForClose()).toEqual({ code: 1000, reason: '' });
  const pageDetails = await clientSocket.waitForClose();
  expect(pageDetails).toEqual({ code: 1000, reason: '', wasClean: true });
  expect(await intercepted.waitForClose()).toEqual(pageDetails);
  expect((await interceptor.readTimeline()).slice(-2)).toEqual([
    'interceptor:onClose',
    'page:close',
  ]);
});

test('a code the page could send reaches the server unchanged', async ({
  client,
  server,
  interceptor,
}) => {
  const { clientSocket, serverSocket, intercepted } = await openSocket({
    client,
    server,
    interceptor,
  });
  expect(await intercepted.close({ code: 4000, reason: 'closed by user' })).toEqual({ ok: true });
  expect(await serverSocket.waitForClose()).toEqual({ code: 4000, reason: 'closed by user' });
  const pageDetails = await clientSocket.waitForClose();
  expect(pageDetails).toEqual({ code: 4000, reason: 'closed by user', wasClean: true });
  expect(await intercepted.waitForClose()).toEqual(pageDetails);
});

test('a code the page could not send reaches the page; the server sees no status', async ({
  client,
  server,
  interceptor,
}) => {
  const { clientSocket, serverSocket, intercepted } = await openSocket({
    client,
    server,
    interceptor,
  });
  expect(await intercepted.close({ code: 1008, reason: 'Policy Violation' })).toEqual({
    ok: true,
  });
  expect(await serverSocket.waitForClose()).toEqual({ code: 1005, reason: '' });
  const pageDetails = await clientSocket.waitForClose();
  expect(pageDetails).toEqual({ code: 1008, reason: 'Policy Violation', wasClean: true });
  expect(await intercepted.waitForClose()).toEqual(pageDetails);
});

test('the page gets one close event, once the socket is closed', async ({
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
    (window as unknown as { closeEvents: unknown[] }).closeEvents = events;
    ws.onclose = (event) => {
      events.push({
        code: event.code,
        reason: event.reason,
        wasClean: event.wasClean,
        isCloseEvent: event instanceof CloseEvent,
        readyState: ws.readyState,
      });
    };
  });

  expect(await intercepted.close({ code: 1001, reason: 'going away' })).toEqual({ ok: true });
  await serverSocket.waitForClose();
  expect(await clientSocket.waitForClose()).toEqual({
    code: 1001,
    reason: 'going away',
    wasClean: true,
  });
  await intercepted.waitForClose();
  const closeEvents = await socket.evaluate(
    () => (window as unknown as { closeEvents: unknown[] }).closeEvents,
  );
  expect(closeEvents).toEqual([
    { code: 1001, reason: 'going away', wasClean: true, isCloseEvent: true, readyState: 3 },
  ]);
  // The harness also fails the test if its own listener saw a second close event.
});

test('closing while connecting gives the page the chosen code', async ({
  client,
  server,
  interceptor,
}) => {
  server.holdNextHandshake();
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  expect(await intercepted.close({ code: 4000, reason: 'cancelled' })).toEqual({ ok: true });
  // Native behavior when a connection is abandoned.
  await clientSocket.waitForError();
  const pageDetails = await clientSocket.waitForClose();
  expect(pageDetails).toEqual({ code: 4000, reason: 'cancelled', wasClean: false });
  expect(await intercepted.waitForClose()).toEqual(pageDetails);
});

test('choosing 1006 always reports an unclean close', async ({ client, server, interceptor }) => {
  const { clientSocket, serverSocket, intercepted } = await openSocket({
    client,
    server,
    interceptor,
  });
  expect(await intercepted.close({ code: 1006 })).toEqual({ ok: true });
  expect(await serverSocket.waitForClose()).toEqual({ code: 1005, reason: '' });
  const pageDetails = await clientSocket.waitForClose();
  expect(pageDetails).toEqual({ code: 1006, reason: '', wasClean: false });
  expect(await intercepted.waitForClose()).toEqual(pageDetails);
});

test('invalid codes and reasons are rejected and change nothing', async ({
  client,
  server,
  interceptor,
}) => {
  const { clientSocket, serverSocket, intercepted } = await openSocket({
    client,
    server,
    interceptor,
  });
  for (const code of [999, 5000, 1000.5, Number.NaN, '1000']) {
    expect(await intercepted.close({ code })).toEqual({ ok: false, error: 'INVALID_CLOSE_CODE' });
  }
  // 'é' is 2 UTF-8 bytes, so this is 124 bytes.
  for (const reason of ['é'.repeat(62), 42]) {
    expect(await intercepted.close({ code: 4000, reason })).toEqual({
      ok: false,
      error: 'INVALID_CLOSE_REASON',
    });
  }
  expect(await intercepted.readyState()).toBe(1);
  await clientSocket.send('still open');
  expect(await intercepted.waitForMessage()).toMatchObject({ data: 'still open' });
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'still open' });

  // Exactly 123 bytes is allowed.
  const longestReason = `${'é'.repeat(61)}a`;
  expect(await intercepted.close({ code: 4000, reason: longestReason })).toEqual({ ok: true });
  expect(await serverSocket.waitForClose()).toEqual({ code: 4000, reason: longestReason });
  expect(await clientSocket.waitForClose()).toEqual({
    code: 4000,
    reason: longestReason,
    wasClean: true,
  });
  await intercepted.waitForClose();
});

test('close fails once the page has started closing', async ({ client, server, interceptor }) => {
  const { clientSocket, serverSocket, intercepted } = await openSocket({
    client,
    server,
    interceptor,
  });
  const alreadyClosing = { ok: false, error: 'ALREADY_CLOSING' };
  // Run in the same task: on loopback the close handshake finishes almost at once.
  const pageSocket = await clientSocket.getHandle();
  const whileClosing = await pageSocket.evaluate((ws, id) => {
    const socket = (window as unknown as HarnessWindow).__harnessConsumer?.sockets[id];
    ws.close(4000, 'page');
    return {
      readyState: socket?.readyState,
      result: socket?.close({ code: 1008 }),
    };
  }, intercepted.id);
  expect(whileClosing).toEqual({ readyState: 2, result: alreadyClosing });

  expect(await serverSocket.waitForClose()).toEqual({ code: 4000, reason: 'page' });
  // The page's own close is not rewritten.
  expect(await clientSocket.waitForClose()).toEqual({ code: 4000, reason: 'page', wasClean: true });
  await intercepted.waitForClose();
  expect(await intercepted.close()).toEqual(alreadyClosing);
});

test("after the consumer closes, the page's close() changes nothing", async ({
  client,
  server,
  interceptor,
}) => {
  const { clientSocket, serverSocket, intercepted } = await openSocket({
    client,
    server,
    interceptor,
  });
  // Run in the same task: on loopback the close handshake finishes almost at once.
  const pageSocket = await clientSocket.getHandle();
  const whileClosing = await pageSocket.evaluate((ws, id) => {
    const socket = (window as unknown as HarnessWindow).__harnessConsumer?.sockets[id];
    const first = socket?.close({ code: 4001, reason: 'consumer' });
    const readyState = socket?.readyState;
    const second = socket?.close({ code: 4002 });
    ws.close(4003, 'page');
    return { first, readyState, second };
  }, intercepted.id);
  expect(whileClosing).toEqual({
    first: { ok: true },
    readyState: 2,
    second: { ok: false, error: 'ALREADY_CLOSING' },
  });

  expect(await serverSocket.waitForClose()).toEqual({ code: 4001, reason: 'consumer' });
  const pageDetails = await clientSocket.waitForClose();
  expect(pageDetails).toEqual({ code: 4001, reason: 'consumer', wasClean: true });
  expect(await intercepted.waitForClose()).toEqual(pageDetails);
});
