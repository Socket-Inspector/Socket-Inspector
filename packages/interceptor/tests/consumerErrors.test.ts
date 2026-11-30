import { expect, test } from './harness';

test('an error in onSocket is reported, and the page socket still works', async ({
  page,
  client,
  server,
  interceptor,
}) => {
  const consoleMessages: string[] = [];
  page.on('console', (message) => {
    consoleMessages.push(message.text());
  });
  await interceptor.evaluate((consumer) => {
    consumer.hooks.onSocket = () => {
      throw new Error('onSocket failed');
    };
  }, undefined);

  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  expect(await interceptor.waitForError()).toBe('onSocket failed');
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();

  await clientSocket.send('from page');
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'from page' });
  serverSocket.send('from server');
  expect(await clientSocket.waitForMessage()).toEqual({ type: 'text', data: 'from server' });
  // The handle still works; only the observer was lost.
  expect(await intercepted.sendToServer('injected')).toEqual({ ok: true });
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'injected' });
  expect(consoleMessages).toEqual([]);
  // The harness fails the test if any callback fired for this socket.
});

test('a throwing onMessage passes the message, even while blocking', async ({
  client,
  server,
  interceptor,
}) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();
  await intercepted.setBlocking(true);
  await interceptor.evaluate((consumer) => {
    consumer.hooks.onMessage = () => {
      throw new Error('onMessage failed');
    };
  }, undefined);

  await clientSocket.send('from page');
  expect(await intercepted.waitForMessage()).toMatchObject({ data: 'from page' });
  expect(await interceptor.waitForError()).toBe('onMessage failed');
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'from page' });

  serverSocket.send('from server');
  expect(await intercepted.waitForMessage()).toMatchObject({ data: 'from server' });
  expect(await interceptor.waitForError()).toBe('onMessage failed');
  expect(await clientSocket.waitForMessage()).toEqual({ type: 'text', data: 'from server' });
});

test('errors in onOpen and onClose are reported, and the page still gets its events', async ({
  client,
  server,
  interceptor,
}) => {
  await interceptor.evaluate((consumer) => {
    consumer.hooks.onOpen = () => {
      throw new Error('onOpen failed');
    };
    consumer.hooks.onClose = () => {
      throw new Error('onClose failed');
    };
  }, undefined);

  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();
  expect(await interceptor.waitForError()).toBe('onOpen failed');

  await clientSocket.close({ code: 4000 });
  expect(await serverSocket.waitForClose()).toEqual({ code: 4000, reason: '' });
  expect(await clientSocket.waitForClose()).toEqual({ code: 4000, reason: '', wasClean: true });
  await intercepted.waitForClose();
  expect(await interceptor.waitForError()).toBe('onClose failed');
});

test('an error in onClose still lets the page get a consumer close', async ({
  client,
  server,
  interceptor,
}) => {
  await interceptor.evaluate((consumer) => {
    consumer.hooks.onClose = () => {
      throw new Error('onClose failed');
    };
  }, undefined);

  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();

  // The interceptor stops the page's own close event, runs `onClose`, then dispatches
  // the rewritten one. A throw in between must not lose it.
  expect(await intercepted.close({ code: 4000, reason: 'consumer' })).toEqual({ ok: true });
  expect(await serverSocket.waitForClose()).toEqual({ code: 4000, reason: 'consumer' });
  const pageDetails = await clientSocket.waitForClose();
  expect(pageDetails).toEqual({ code: 4000, reason: 'consumer', wasClean: true });
  expect(await intercepted.waitForClose()).toEqual(pageDetails);
  expect(await interceptor.waitForError()).toBe('onClose failed');
});

test('an error thrown by onError is swallowed', async ({ page, client, server, interceptor }) => {
  const consoleMessages: string[] = [];
  page.on('console', (message) => {
    consoleMessages.push(message.text());
  });
  await interceptor.evaluate((consumer) => {
    consumer.hooks.onMessage = () => {
      throw new Error('onMessage failed');
    };
    consumer.hooks.onError = () => {
      throw new Error('onError failed');
    };
  }, undefined);

  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const intercepted = await interceptor.waitForSocket();
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();

  await clientSocket.send('from page');
  expect(await intercepted.waitForMessage()).toMatchObject({ data: 'from page' });
  expect(await interceptor.waitForError()).toBe('onMessage failed');
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'from page' });
  expect(consoleMessages).toEqual([]);
  // The harness fails the test on any uncaught page error.
});
