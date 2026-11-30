import { expect, type HarnessWindow, test } from './harness';

test('onSocket runs inside the constructor with the socket URL', async ({
  client,
  server,
  interceptor,
}) => {
  const url = server.getWsUrl('/socket?id=1');
  const clientSocket = await client.openSocket(url);
  const intercepted = await interceptor.waitForSocket();
  expect(intercepted.url).toBe(url);
  expect(intercepted.readyStateInOnSocket).toBe(0);
  expect((await interceptor.readTimeline()).slice(0, 2)).toEqual([
    'interceptor:onSocket',
    'page:constructed',
  ]);
  await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();
});

test('onSocket gets a relative URL resolved, as WebSocket#url reports it', async ({
  page,
  server,
  interceptor,
}) => {
  const pageUrl = await page.evaluate(() => {
    const harnessWindow = window as unknown as HarnessWindow;
    harnessWindow.__harnessSockets ??= new Map();
    const socket = new WebSocket('/relative?q=1');
    harnessWindow.__harnessSockets.set(-1, socket);
    return socket.url;
  });
  expect(pageUrl).toBe(server.getWsUrl('/relative?q=1'));
  const intercepted = await interceptor.waitForSocket();
  expect(intercepted.url).toBe(pageUrl);
  await server.waitForConnection();
  await intercepted.waitForOpen();
});

test('onOpen waits for the handshake and runs before page open listeners', async ({
  client,
  server,
  interceptor,
}) => {
  const handshake = server.holdNextHandshake();
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  expect(await intercepted.readyState()).toBe(0);
  expect(await interceptor.readTimeline()).toEqual(['interceptor:onSocket', 'page:constructed']);

  handshake.release();
  await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();
  expect(await intercepted.readyState()).toBe(1);
  expect(await interceptor.readTimeline()).toEqual([
    'interceptor:onSocket',
    'page:constructed',
    'interceptor:onOpen',
    'page:open',
  ]);
});

test('onMessage sees text in both directions before the other side gets it', async ({
  client,
  server,
  interceptor,
}) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();

  await clientSocket.send('from page');
  expect(await intercepted.waitForMessage()).toEqual({
    direction: 'client-to-server',
    type: 'text',
    data: 'from page',
  });
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'from page' });

  serverSocket.send('from server');
  expect(await intercepted.waitForMessage()).toEqual({
    direction: 'server-to-client',
    type: 'text',
    data: 'from server',
  });
  expect(await clientSocket.waitForMessage()).toEqual({ type: 'text', data: 'from server' });

  expect((await interceptor.readTimeline()).slice(4)).toEqual([
    'interceptor:onMessage',
    'interceptor:onMessage',
    'page:message',
  ]);
});

for (const as of ['arraybuffer', 'typedarray', 'dataview', 'blob'] as const) {
  test(`onMessage sees binary sent as ${as} by its byte length`, async ({
    client,
    server,
    interceptor,
  }) => {
    const clientSocket = await client.openSocket(server.getWsUrl('/'));
    const intercepted = await interceptor.waitForSocket();
    const serverSocket = await server.waitForConnection();
    await clientSocket.waitForOpen();
    await intercepted.waitForOpen();
    await clientSocket.send({ bytes: [1, 2, 3, 4, 5], as });
    expect(await intercepted.waitForMessage()).toEqual({
      direction: 'client-to-server',
      type: 'binary',
      byteLength: 5,
    });
    expect(await serverSocket.waitForMessage()).toEqual({ type: 'binary', data: [1, 2, 3, 4, 5] });
  });
}

for (const binaryType of ['blob', 'arraybuffer'] as const) {
  test(`onMessage sees binary received as ${binaryType} without changing it`, async ({
    client,
    server,
    interceptor,
  }) => {
    const clientSocket = await client.openSocket(server.getWsUrl('/'), { binaryType });
    const intercepted = await interceptor.waitForSocket();
    const serverSocket = await server.waitForConnection();
    await clientSocket.waitForOpen();
    await intercepted.waitForOpen();
    serverSocket.send([9, 8, 7]);
    expect(await intercepted.waitForMessage()).toEqual({
      direction: 'server-to-client',
      type: 'binary',
      byteLength: 3,
    });
    expect(await clientSocket.waitForMessage()).toEqual({
      type: 'binary',
      data: [9, 8, 7],
      binaryType,
    });
  });
}

test('sends that never reach the server are not reported', async ({
  client,
  server,
  interceptor,
}) => {
  const handshake = server.holdNextHandshake();
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  await expect(clientSocket.send('while connecting')).rejects.toThrow(/InvalidStateError/);

  handshake.release();
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();
  await (
    await clientSocket.getHandle()
  ).evaluate((ws) => {
    ws.close();
    ws.send('while closing');
  });
  expect(await serverSocket.waitForClose()).toEqual({ code: 1005, reason: '' });
  expect(await intercepted.waitForClose()).toEqual(await clientSocket.waitForClose());
  // The harness fails the test if `onMessage` saw either send.
});

test('onClose reports a page close with what the page sees, before page listeners', async ({
  client,
  server,
  interceptor,
}) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();

  await clientSocket.close({ code: 4000, reason: 'page bye' });
  expect(await serverSocket.waitForClose()).toEqual({ code: 4000, reason: 'page bye' });
  const pageDetails = await clientSocket.waitForClose();
  expect(pageDetails).toEqual({ code: 4000, reason: 'page bye', wasClean: true });
  expect(await intercepted.waitForClose()).toEqual(pageDetails);
  expect((await interceptor.readTimeline()).slice(-2)).toEqual([
    'interceptor:onClose',
    'page:close',
  ]);
});

test('onClose reports a server close with what the page sees', async ({
  client,
  server,
  interceptor,
}) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();

  serverSocket.close({ code: 4001, reason: 'server bye' });
  const pageDetails = await clientSocket.waitForClose();
  expect(pageDetails).toEqual({ code: 4001, reason: 'server bye', wasClean: true });
  expect(await intercepted.waitForClose()).toEqual(pageDetails);
});

test('onClose reports a socket that never connected, without onOpen', async ({
  client,
  server,
  interceptor,
}) => {
  server.rejectNextHandshake();
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  await clientSocket.waitForError();
  const pageDetails = await clientSocket.waitForClose();
  expect(pageDetails).toEqual({ code: 1006, reason: '', wasClean: false });
  expect(await intercepted.waitForClose()).toEqual(pageDetails);
  expect(await interceptor.readTimeline()).toEqual([
    'interceptor:onSocket',
    'page:constructed',
    'page:error',
    'interceptor:onClose',
    'page:close',
  ]);
});

test('events the page dispatches itself are not reported, and still reach the page', async ({
  client,
  server,
  interceptor,
}) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();
  // Even a blocking consumer must not stop events the page dispatches.
  await intercepted.setBlocking(true);

  await (
    await clientSocket.getHandle()
  ).evaluate((ws) => {
    ws.dispatchEvent(new MessageEvent('message', { data: 'dispatched by the page' }));
  });
  expect(await clientSocket.waitForMessage()).toEqual({
    type: 'text',
    data: 'dispatched by the page',
  });
  // The harness fails the test if `onMessage` saw it.
});

test('a close event the page dispatches itself is not reported', async ({
  page,
  server,
  interceptor,
}) => {
  // Not opened through `client`, whose recorder would treat the fake close as real.
  await page.evaluate(async (url) => {
    const harnessWindow = window as unknown as HarnessWindow;
    harnessWindow.__harnessSockets ??= new Map();
    const socket = new WebSocket(url);
    harnessWindow.__harnessSockets.set(-1, socket);
    await new Promise((resolve) => {
      socket.addEventListener('open', resolve, { once: true });
    });
    socket.dispatchEvent(new CloseEvent('close', { code: 4002, reason: 'fake' }));
  }, server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  const serverSocket = await server.waitForConnection();
  await intercepted.waitForOpen();
  expect(await intercepted.readyState()).toBe(1);

  await page.evaluate(() => {
    (window as unknown as HarnessWindow).__harnessSockets?.get(-1)?.close(4000, 'real');
  });
  expect(await serverSocket.waitForClose()).toEqual({ code: 4000, reason: 'real' });
  expect(await intercepted.waitForClose()).toEqual({ code: 4000, reason: 'real', wasClean: true });
});

test('each concurrent socket gets its own handle and events', async ({
  client,
  server,
  interceptor,
}) => {
  const clientSocketA = await client.openSocket(server.getWsUrl('/a'));
  const interceptedA = await interceptor.waitForSocket();
  const clientSocketB = await client.openSocket(server.getWsUrl('/b'));
  const interceptedB = await interceptor.waitForSocket();
  expect([interceptedA.url, interceptedB.url]).toEqual([
    server.getWsUrl('/a'),
    server.getWsUrl('/b'),
  ]);
  const [serverSocketA, serverSocketB] = [
    await server.waitForConnection(),
    await server.waitForConnection(),
  ].toSorted((x, y) => x.path.localeCompare(y.path));
  await Promise.all([clientSocketA.waitForOpen(), clientSocketB.waitForOpen()]);
  await Promise.all([interceptedA.waitForOpen(), interceptedB.waitForOpen()]);

  await clientSocketB.send('from b');
  expect(await interceptedB.waitForMessage()).toEqual({
    direction: 'client-to-server',
    type: 'text',
    data: 'from b',
  });
  expect(await serverSocketB.waitForMessage()).toEqual({ type: 'text', data: 'from b' });

  serverSocketA.send('to a');
  expect(await interceptedA.waitForMessage()).toEqual({
    direction: 'server-to-client',
    type: 'text',
    data: 'to a',
  });
  expect(await clientSocketA.waitForMessage()).toEqual({ type: 'text', data: 'to a' });

  await clientSocketA.close({ code: 4000 });
  expect(await interceptedA.waitForClose()).toEqual({ code: 4000, reason: '', wasClean: true });
  expect(await serverSocketA.waitForClose()).toEqual({ code: 4000, reason: '' });
  expect(await interceptedB.readyState()).toBe(1);
});

test('sends that native send rejects are not reported', async ({ client, server, interceptor }) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();
  const errors = await (
    await clientSocket.getHandle()
  ).evaluate((ws) => {
    const attempt = (data: unknown) => {
      try {
        ws.send(data as ArrayBuffer);
        return 'no error';
      } catch (caught) {
        return (caught as Error).name;
      }
    };
    // Shared memory from WebAssembly, which needs no `SharedArrayBuffer` global. (The
    // config exposes that global, for the `SharedArrayBuffer` cases below.)
    const wasmBuffer = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true })
      .buffer as unknown as ArrayBuffer;
    // WebIDL rejects resizable buffers, and views on them, unless `[AllowResizable]`. It
    // rejects shared buffers, and views on them, unless `[AllowShared]`.
    const results = [
      attempt(new ArrayBuffer(4, { maxByteLength: 8 })),
      attempt(new Uint8Array(new ArrayBuffer(4, { maxByteLength: 8 }))),
      attempt(new DataView(new ArrayBuffer(4, { maxByteLength: 8 }), 0, 2)),
      attempt(new SharedArrayBuffer(4)),
      attempt(new Uint8Array(new SharedArrayBuffer(4))),
      attempt(new DataView(new SharedArrayBuffer(4), 0, 2)),
      attempt(wasmBuffer),
      attempt(new Uint8Array(wasmBuffer, 0, 4)),
    ];
    ws.send('after');
    return results;
  });
  expect(errors).toEqual(Array.from({ length: 8 }, () => 'TypeError'));
  // The first message the consumer sees is the one sent after the failed sends.
  expect(await intercepted.waitForMessage()).toEqual({
    direction: 'client-to-server',
    type: 'text',
    data: 'after',
  });
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'after' });
});

test('a send whose toString closes the socket is not reported', async ({
  client,
  server,
  interceptor,
}) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();
  await (
    await clientSocket.getHandle()
  ).evaluate((ws) => {
    // Native converts the argument first, then checks `readyState`: by then the socket
    // is CLOSING, so the message is discarded.
    const value = {
      toString() {
        ws.close(4000);
        return 'never sent';
      },
    };
    ws.send(value as unknown as string);
  });
  expect(await serverSocket.waitForClose()).toEqual({ code: 4000, reason: '' });
  expect(await intercepted.waitForClose()).toEqual(await clientSocket.waitForClose());
  // The harness fails the test if `onMessage` saw the send.
});
