import { expect, type HarnessWindow, test } from './harness';

test('patching a window twice throws', async ({ page }) => {
  const message = await page.evaluate(() => {
    const harnessWindow = window as unknown as HarnessWindow;
    try {
      harnessWindow.__interceptor?.patchWebSocket(harnessWindow, { onSocket() {} });
      return 'no error';
    } catch (caught) {
      return (caught as Error).message;
    }
  });
  expect(message).toBe('patchWebSocket: this window is already patched');
});

test('the patch changes neither function source text nor native constructor errors', async ({
  page,
  client,
  server,
  interceptor,
}) => {
  // Native errors reach the page and never call `onSocket` (the harness fails the test
  // if it reports a socket the test didn't read).
  const errorNames = await page.evaluate(() => {
    const names: string[] = [];
    for (const url of ['http://[::1', 'ftp://127.0.0.1/']) {
      try {
        new WebSocket(url);
      } catch (caught) {
        names.push((caught as Error).name);
      }
    }
    return names;
  });
  expect(errorNames).toEqual(['SyntaxError', 'SyntaxError']);

  const url = server.getWsUrl('/after-errors');
  const clientSocket = await client.openSocket(url);
  const intercepted = await interceptor.waitForSocket();
  expect(intercepted.url).toBe(url);
  await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();
});

test('sockets constructed through a subclass are intercepted', async ({
  page,
  server,
  interceptor,
}) => {
  await page.evaluate(async (url) => {
    class TaggedSocket extends WebSocket {}
    const socket = new TaggedSocket(url);
    await new Promise((resolve) => {
      socket.addEventListener('open', resolve, { once: true });
    });
    socket.send('from subclass');
  }, server.getWsUrl('/subclass'));
  const intercepted = await interceptor.waitForSocket();
  expect(intercepted.url).toBe(server.getWsUrl('/subclass'));
  const serverSocket = await server.waitForConnection();
  await intercepted.waitForOpen();
  expect(await intercepted.waitForMessage()).toEqual({
    direction: 'client-to-server',
    type: 'text',
    data: 'from subclass',
  });
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'from subclass' });
});

test('a specific window can be patched, such as a same-origin iframe', async ({ page, server }) => {
  const result = await page.evaluate(async (url) => {
    const harnessWindow = window as unknown as HarnessWindow;
    const iframe = document.createElement('iframe');
    document.body.append(iframe);
    const frameWindow = iframe.contentWindow as Window & typeof globalThis;
    const keysBefore = Reflect.ownKeys(frameWindow).map(String);

    const seen: string[] = [];
    const patch = harnessWindow.__interceptor?.patchWebSocket(frameWindow, {
      onSocket(socket) {
        seen.push(`onSocket ${socket.url}`);
        return {
          onOpen() {
            seen.push('onOpen');
            socket.sendToClient('injected');
          },
        };
      },
    });
    const keysAfter = Reflect.ownKeys(frameWindow).map(String);

    const socket = new frameWindow.WebSocket(url);
    const event = await new Promise<MessageEvent>((resolve) => {
      socket.addEventListener('message', resolve, { once: true });
    });
    socket.close(4000);
    await new Promise((resolve) => {
      socket.addEventListener('close', resolve, { once: true });
    });
    patch?.restore();
    iframe.remove();
    return {
      keysUnchanged: JSON.stringify(keysBefore) === JSON.stringify(keysAfter),
      seen,
      data: event.data as unknown,
      eventFromFrameRealm: event instanceof frameWindow.MessageEvent,
      eventFromTopRealm: event instanceof MessageEvent,
    };
  }, server.getWsUrl('/frame'));
  expect(result).toEqual({
    keysUnchanged: true,
    seen: [`onSocket ${server.getWsUrl('/frame')}`, 'onOpen'],
    data: 'injected',
    eventFromFrameRealm: true,
    eventFromTopRealm: false,
  });
  const serverSocket = await server.waitForConnection();
  expect(await serverSocket.waitForClose()).toEqual({ code: 4000, reason: '' });
  // The top window's interceptor never saw the frame's socket.
});

test('restore puts the natives back and detaches from every socket', async ({
  page,
  client,
  server,
  interceptor,
}) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/before'));
  const intercepted = await interceptor.waitForSocket();
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await intercepted.waitForOpen();

  const sourceText = await page.evaluate(() => {
    const harnessWindow = window as unknown as HarnessWindow;
    const read = () => ({
      constructor: Function.prototype.toString.call(WebSocket),
      send: Function.prototype.toString.call(Reflect.get(WebSocket.prototype, 'send')),
      prototypeConstructorIsWebSocket: WebSocket.prototype.constructor === WebSocket,
    });
    const patched = read();
    harnessWindow.__harnessPatch?.restore();
    // A second restore does nothing.
    harnessWindow.__harnessPatch?.restore();
    return { patched, restored: read() };
  });
  // A proxy prints without the function's name.
  expect(sourceText).toEqual({
    patched: {
      constructor: 'function () { [native code] }',
      send: 'function () { [native code] }',
      prototypeConstructorIsWebSocket: true,
    },
    restored: {
      constructor: 'function WebSocket() { [native code] }',
      send: 'function send() { [native code] }',
      prototypeConstructorIsWebSocket: true,
    },
  });

  // The live socket keeps working, unobserved.
  await clientSocket.send('after restore');
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'after restore' });
  serverSocket.send('after restore');
  expect(await clientSocket.waitForMessage()).toEqual({ type: 'text', data: 'after restore' });
  const detached = { ok: false, error: 'DETACHED' };
  expect(await intercepted.sendToServer('x')).toEqual(detached);
  expect(await intercepted.sendToClient('x')).toEqual(detached);
  expect(await intercepted.close()).toEqual(detached);
  expect(await intercepted.readyState()).toBe(1);

  // New sockets aren't seen either.
  const newClientSocket = await client.openSocket(server.getWsUrl('/after'));
  await server.waitForConnection();
  await newClientSocket.waitForOpen();

  await clientSocket.close({ code: 4000 });
  expect(await serverSocket.waitForClose()).toEqual({ code: 4000, reason: '' });
  expect(await clientSocket.waitForClose()).toEqual({ code: 4000, reason: '', wasClean: true });
  // The harness fails the test if the consumer reported anything after `restore()`.
});

test('a restored window can be patched again', async ({ page, server }) => {
  const url = server.getWsUrl('/repatched');
  const seen = await page.evaluate(async (socketUrl) => {
    const harnessWindow = window as unknown as HarnessWindow;
    harnessWindow.__harnessPatch?.restore();
    const urls: string[] = [];
    harnessWindow.__interceptor?.patchWebSocket(harnessWindow, {
      onSocket(socket) {
        urls.push(socket.url);
      },
    });
    const socket = new WebSocket(socketUrl);
    await new Promise((resolve) => {
      socket.addEventListener('open', resolve, { once: true });
    });
    return urls;
  }, url);
  expect(seen).toEqual([url]);
  await server.waitForConnection();
});
