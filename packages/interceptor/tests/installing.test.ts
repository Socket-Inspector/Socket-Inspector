import type { InterceptedSocket } from '..';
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

test('native constructor errors reach the page without calling onSocket', async ({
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

test('a specific window can be patched, such as a same-origin iframe', async ({
  page,
  server,
  // Fails the test if a harness consumer, the top window's or the frame's, reports the
  // frame's socket.
  interceptor: _interceptor,
}) => {
  const result = await page.evaluate(async (url) => {
    const harnessWindow = window as unknown as HarnessWindow;
    const iframe = document.createElement('iframe');
    document.body.append(iframe);
    const frameWindow = iframe.contentWindow as HarnessWindow;
    // Playwright runs the init scripts in the frame too, so it starts out patched by its own
    // copy of the bundle. Restore that, so this test patches a native `WebSocket`.
    frameWindow.__harnessPatch?.restore();
    const keysBefore = Reflect.ownKeys(frameWindow).map(String);

    const seen: string[] = [];
    let handle: InterceptedSocket | undefined;
    const patch = harnessWindow.__interceptor?.patchWebSocket(frameWindow, {
      onSocket(socket) {
        handle = socket;
        seen.push(`onSocket ${socket.url}`);
        return {
          onOpen() {
            seen.push('onOpen');
          },
          onClose({ code }) {
            seen.push(`onClose ${code}`);
          },
        };
      },
    });
    const keysAfter = Reflect.ownKeys(frameWindow).map(String);

    const socket = new frameWindow.WebSocket(url);
    await new Promise((resolve) => {
      socket.addEventListener('open', resolve, { once: true });
    });
    const nextMessage = async (inject: () => void) => {
      const received = new Promise<MessageEvent>((resolve) => {
        socket.addEventListener('message', resolve, { once: true });
      });
      inject();
      return received;
    };
    // Each value the interceptor creates must come from the frame's realm, not the top one.
    // The buffer is from the top realm, so its copy must not be.
    const text = await nextMessage(() => handle?.sendToClient('injected'));
    socket.binaryType = 'blob';
    const blob = await nextMessage(() => handle?.sendToClient(new Uint8Array([1]).buffer));
    socket.binaryType = 'arraybuffer';
    const buffer = await nextMessage(() => handle?.sendToClient(new Uint8Array([2]).buffer));
    const closed = new Promise<CloseEvent>((resolve) => {
      socket.addEventListener('close', resolve, { once: true });
    });
    handle?.close({ code: 4000 });
    const close = await closed;
    patch?.restore();
    iframe.remove();
    return {
      keysUnchanged: JSON.stringify(keysBefore) === JSON.stringify(keysAfter),
      seen,
      data: text.data as unknown,
      realms: {
        messageEvent: [text instanceof frameWindow.MessageEvent, text instanceof MessageEvent],
        blob: [blob.data instanceof frameWindow.Blob, blob.data instanceof Blob],
        arrayBuffer: [
          buffer.data instanceof frameWindow.ArrayBuffer,
          buffer.data instanceof ArrayBuffer,
        ],
        closeEvent: [close instanceof frameWindow.CloseEvent, close instanceof CloseEvent],
      },
    };
  }, server.getWsUrl('/frame'));
  const frameRealmOnly = [true, false];
  expect(result).toEqual({
    keysUnchanged: true,
    seen: [`onSocket ${server.getWsUrl('/frame')}`, 'onOpen', 'onClose 4000'],
    data: 'injected',
    realms: {
      messageEvent: frameRealmOnly,
      blob: frameRealmOnly,
      arrayBuffer: frameRealmOnly,
      closeEvent: frameRealmOnly,
    },
  });
  const serverSocket = await server.waitForConnection();
  expect(await serverSocket.waitForClose()).toEqual({ code: 4000, reason: '' });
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

  const { timelineLengthAtRestore, ...sourceText } = await page.evaluate(() => {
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
    return {
      patched,
      restored: read(),
      timelineLengthAtRestore: harnessWindow.__harnessTimeline?.length ?? 0,
    };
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
  // No callback fired after `restore()`. The harness catches unread sockets and messages,
  // but not an `onOpen` or `onClose` the test never waited for.
  const afterRestore = (await interceptor.readTimeline()).slice(timelineLengthAtRestore);
  expect(afterRestore).toEqual(['page:message', 'page:constructed', 'page:open', 'page:close']);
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
