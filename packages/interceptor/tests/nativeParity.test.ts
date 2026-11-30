import { expect, test } from './harness';

test('constructing a socket connects to the server', async ({ client, server }) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/socket'));
  const serverSocket = await server.waitForConnection();
  expect(serverSocket.path).toBe('/socket');
  await clientSocket.waitForOpen();
});

test('page close code and reason reach the server unchanged', async ({ client, server }) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await clientSocket.close({ code: 4000, reason: 'bye' });
  expect(await serverSocket.waitForClose()).toEqual({ code: 4000, reason: 'bye' });
  expect(await clientSocket.waitForClose()).toEqual({ code: 4000, reason: 'bye', wasClean: true });
});

test('text messages are delivered in both directions', async ({ client, server }) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await clientSocket.send('hello from client');
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'hello from client' });
  serverSocket.send('hello from server');
  expect(await clientSocket.waitForMessage()).toEqual({ type: 'text', data: 'hello from server' });
});

test('send while connecting throws and is not delivered later', async ({ client, server }) => {
  const handshake = server.holdNextHandshake();
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  await expect(clientSocket.send('too early')).rejects.toThrow(/InvalidStateError/);
  handshake.release();
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  await clientSocket.send('after open');
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'after open' });
});

test('server close code and reason reach the page unchanged', async ({ client, server }) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  serverSocket.close({ code: 4001, reason: 'server bye' });
  expect(await clientSocket.waitForClose()).toEqual({
    code: 4001,
    reason: 'server bye',
    wasClean: true,
  });
});

test('concurrent sockets keep their traffic separate', async ({ client, server }) => {
  const clientSocketA = await client.openSocket(server.getWsUrl('/a'));
  const clientSocketB = await client.openSocket(server.getWsUrl('/b'));
  const [serverSocketA, serverSocketB] = [
    await server.waitForConnection(),
    await server.waitForConnection(),
  ].toSorted((x, y) => x.path.localeCompare(y.path));
  await Promise.all([clientSocketA.waitForOpen(), clientSocketB.waitForOpen()]);

  await clientSocketA.send('from a');
  await clientSocketB.send('from b');
  expect(await serverSocketA.waitForMessage()).toEqual({ type: 'text', data: 'from a' });
  expect(await serverSocketB.waitForMessage()).toEqual({ type: 'text', data: 'from b' });

  serverSocketB.send('to b');
  serverSocketA.send('to a');
  expect(await clientSocketA.waitForMessage()).toEqual({ type: 'text', data: 'to a' });
  expect(await clientSocketB.waitForMessage()).toEqual({ type: 'text', data: 'to b' });

  await clientSocketA.close({ code: 4001 });
  expect(await serverSocketA.waitForClose()).toEqual({ code: 4001, reason: '' });
  await clientSocketB.send('still open');
  expect(await serverSocketB.waitForMessage()).toEqual({ type: 'text', data: 'still open' });
});

test('readyState stays CONNECTING until the handshake completes', async ({ client, server }) => {
  const handshake = server.holdNextHandshake();
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const socket = await clientSocket.getHandle();
  expect(await socket.evaluate((ws) => ws.readyState)).toBe(0);
  handshake.release();
  await server.waitForConnection();
  await clientSocket.waitForOpen();
  expect(await socket.evaluate((ws) => ws.readyState)).toBe(1);
});

test('a rejected handshake fires error, then close with 1006', async ({ client, server }) => {
  server.rejectNextHandshake();
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  await clientSocket.waitForError();
  expect(await clientSocket.waitForClose()).toEqual({ code: 1006, reason: '', wasClean: false });
});

test('page close while connecting fires error, then close with 1006', async ({
  client,
  server,
}) => {
  server.holdNextHandshake();
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  await clientSocket.close({ code: 4000, reason: 'never mind' });
  await clientSocket.waitForError();
  expect(await clientSocket.waitForClose()).toEqual({ code: 1006, reason: '', wasClean: false });
});

for (const as of ['arraybuffer', 'typedarray', 'dataview', 'blob'] as const) {
  test(`binary sent as ${as} reaches the server unchanged`, async ({ client, server }) => {
    const clientSocket = await client.openSocket(server.getWsUrl('/'));
    const serverSocket = await server.waitForConnection();
    await clientSocket.waitForOpen();
    await clientSocket.send({ bytes: [0, 1, 127, 255], as });
    expect(await serverSocket.waitForMessage()).toEqual({ type: 'binary', data: [0, 1, 127, 255] });
  });
}

test('views on a detached buffer are sent as empty frames', async ({ client, server }) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  const errors = await (
    await clientSocket.getHandle()
  ).evaluate((ws) => {
    const attempt = (makeView: (buffer: ArrayBuffer) => ArrayBufferView<ArrayBuffer>) => {
      const buffer = new ArrayBuffer(4);
      const view = makeView(buffer);
      structuredClone(buffer, { transfer: [buffer] });
      try {
        ws.send(view);
        return 'no error';
      } catch (caught) {
        return `${(caught as Error).name}: ${(caught as Error).message}`;
      }
    };
    const results = [
      attempt((buffer) => new Uint8Array(buffer)),
      attempt((buffer) => new DataView(buffer)),
    ];
    ws.send('after');
    return results;
  });
  expect(errors).toEqual(['no error', 'no error']);
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'binary', data: [] });
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'binary', data: [] });
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'after' });
});

test('send rejects a DataView whose resizable buffer shrank past its end', async ({
  client,
  server,
}) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  const error = await (
    await clientSocket.getHandle()
  ).evaluate((ws) => {
    const buffer = new ArrayBuffer(4, { maxByteLength: 8 });
    const view = new DataView(buffer, 0, 4);
    buffer.resize(2);
    let result = 'no error';
    try {
      ws.send(view);
    } catch (caught) {
      result = `${(caught as Error).name}: ${(caught as Error).message}`;
    }
    ws.send('after');
    return result;
  });
  expect(error).toBe(
    "TypeError: Failed to execute 'send' on 'WebSocket': The provided ArrayBufferView value must not be resizable.",
  );
  // The first message the server gets is the one sent after the failed send.
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'after' });
});

for (const binaryType of ['blob', 'arraybuffer'] as const) {
  test(`server messages keep their order and arrive as ${binaryType}`, async ({
    client,
    server,
  }) => {
    const clientSocket = await client.openSocket(server.getWsUrl('/'), { binaryType });
    const serverSocket = await server.waitForConnection();
    await clientSocket.waitForOpen();
    serverSocket.send('first');
    serverSocket.send([1, 2, 3]);
    serverSocket.send('last');
    expect(await clientSocket.waitForMessage()).toEqual({ type: 'text', data: 'first' });
    expect(await clientSocket.waitForMessage()).toEqual({
      type: 'binary',
      data: [1, 2, 3],
      binaryType,
    });
    expect(await clientSocket.waitForMessage()).toEqual({ type: 'text', data: 'last' });
  });
}

test('lone surrogates are sent as U+FFFD', async ({ client, server }) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  // Built in the page: a lone surrogate might not survive the trip through Playwright.
  await (
    await clientSocket.getHandle()
  ).evaluate((ws) => {
    ws.send(`a${String.fromCharCode(0xd800)}b`);
  });
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'a�b' });
});

test('send converts other values to a string exactly once', async ({ client, server }) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  const toStringCalls = await (
    await clientSocket.getHandle()
  ).evaluate((ws) => {
    let calls = 0;
    const value = {
      toString() {
        calls++;
        return 'from toString';
      },
    };
    ws.send(value as unknown as string);
    ws.send(null as unknown as string);
    return calls;
  });
  expect(toStringCalls).toBe(1);
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'from toString' });
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'null' });
});

test('send with a throwing toString calls it once and sends nothing', async ({
  client,
  server,
}) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  const result = await (
    await clientSocket.getHandle()
  ).evaluate((ws) => {
    let calls = 0;
    const value = {
      toString() {
        calls++;
        throw new Error('toString failed');
      },
    };
    let error = 'no error';
    try {
      ws.send(value as unknown as string);
    } catch (caught) {
      error = `${(caught as Error).name}: ${(caught as Error).message}`;
    }
    ws.send('after');
    return { calls, error };
  });
  expect(result).toEqual({ calls: 1, error: 'Error: toString failed' });
  // The first message the server gets is the one sent after the failed send.
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'after' });
});

// Needs `SharedArrayBuffer`, which `playwright.config.ts` exposes on the test page.
test('send rejects shared buffers and their views and sends nothing', async ({
  client,
  server,
}) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  const errors = await (
    await clientSocket.getHandle()
  ).evaluate((ws) => {
    const attempt = (data: unknown) => {
      try {
        ws.send(data as ArrayBuffer);
        return 'no error';
      } catch (caught) {
        return `${(caught as Error).name}: ${(caught as Error).message}`;
      }
    };
    const results = [
      attempt(new SharedArrayBuffer(4)),
      attempt(new Uint8Array(new SharedArrayBuffer(4))),
      attempt(new DataView(new SharedArrayBuffer(4))),
    ];
    ws.send('after');
    return results;
  });
  expect(errors).toEqual([
    "TypeError: Failed to execute 'send' on 'WebSocket': parameter 1 is not of type 'ArrayBuffer'.",
    "TypeError: Failed to execute 'send' on 'WebSocket': The provided ArrayBufferView value must not be shared.",
    "TypeError: Failed to execute 'send' on 'WebSocket': The provided ArrayBufferView value must not be shared.",
  ]);
  // The first message the server gets is the one sent after the failed sends.
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'after' });
});

test('send without an argument throws', async ({ client, server }) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  await server.waitForConnection();
  await clientSocket.waitForOpen();
  const error = await (
    await clientSocket.getHandle()
  ).evaluate((ws) => {
    try {
      (ws.send as () => void)();
      return 'no error';
    } catch (caught) {
      return `${(caught as Error).name}: ${(caught as Error).message}`;
    }
  });
  expect(error).toBe(
    "TypeError: Failed to execute 'send' on 'WebSocket': 1 argument required, but only 0 present.",
  );
});

test('the WebSocket constructor and its prototype look native', async ({ page }) => {
  const shape = await page.evaluate(() => {
    const describe = (descriptor: PropertyDescriptor | undefined) => ({
      writable: descriptor?.writable,
      enumerable: descriptor?.enumerable,
      configurable: descriptor?.configurable,
    });
    return {
      typeOf: typeof WebSocket,
      name: WebSocket.name,
      length: WebSocket.length,
      constants: [WebSocket.CONNECTING, WebSocket.OPEN, WebSocket.CLOSING, WebSocket.CLOSED],
      ownKeys: Reflect.ownKeys(WebSocket).map(String).toSorted(),
      prototypeKeys: Object.keys(WebSocket.prototype),
      prototypeConstructorIsWebSocket: WebSocket.prototype.constructor === WebSocket,
      sendName: WebSocket.prototype.send.name,
      sendLength: WebSocket.prototype.send.length,
      windowDescriptor: describe(Object.getOwnPropertyDescriptor(window, 'WebSocket')),
      sendDescriptor: describe(Object.getOwnPropertyDescriptor(WebSocket.prototype, 'send')),
      constructorDescriptor: describe(
        Object.getOwnPropertyDescriptor(WebSocket.prototype, 'constructor'),
      ),
    };
  });
  const dataProperty = (enumerable: boolean) => ({
    writable: true,
    enumerable,
    configurable: true,
  });
  expect(shape).toEqual({
    typeOf: 'function',
    name: 'WebSocket',
    length: 1,
    constants: [0, 1, 2, 3],
    ownKeys: ['CLOSED', 'CLOSING', 'CONNECTING', 'OPEN', 'length', 'name', 'prototype'],
    prototypeKeys: [
      'url',
      'readyState',
      'bufferedAmount',
      'onopen',
      'onerror',
      'onclose',
      'extensions',
      'protocol',
      'onmessage',
      'binaryType',
      'CONNECTING',
      'OPEN',
      'CLOSING',
      'CLOSED',
      'close',
      'send',
    ],
    prototypeConstructorIsWebSocket: true,
    sendName: 'send',
    sendLength: 1,
    windowDescriptor: dataProperty(false),
    sendDescriptor: dataProperty(true),
    constructorDescriptor: dataProperty(false),
  });
});

test('socket instances look native', async ({ client, server }) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  await server.waitForConnection();
  const shape = await (
    await clientSocket.getHandle()
  ).evaluate((ws) => ({
    isWebSocket: ws instanceof WebSocket,
    constructorIsWebSocket: ws.constructor === WebSocket,
    prototypeIsWebSocketPrototype: Object.getPrototypeOf(ws) === WebSocket.prototype,
    ownKeys: Reflect.ownKeys(ws).map(String),
  }));
  expect(shape).toEqual({
    isWebSocket: true,
    constructorIsWebSocket: true,
    prototypeIsWebSocketPrototype: true,
    ownKeys: [],
  });
  await clientSocket.waitForOpen();
});

test('invalid constructor and send calls throw native errors', async ({ page }) => {
  const errors = await page.evaluate(() => {
    const attempt = (run: () => unknown) => {
      try {
        run();
        return 'no error';
      } catch (caught) {
        return `${(caught as Error).name}: ${(caught as Error).message}`;
      }
    };
    return [
      attempt(() => new WebSocket('http://[::1')),
      attempt(() => new WebSocket('ftp://127.0.0.1/')),
      attempt(() => new WebSocket('ws://127.0.0.1:1/', ['a', 'a'])),
      attempt(() => {
        (WebSocket as unknown as () => void)();
      }),
      attempt(() => {
        WebSocket.prototype.send.call({} as WebSocket, 'x');
      }),
    ];
  });
  expect(errors).toEqual([
    "SyntaxError: Failed to construct 'WebSocket': The URL 'http://[::1' is invalid.",
    "SyntaxError: Failed to construct 'WebSocket': The URL's scheme must be either 'http', 'https', 'ws', or 'wss'. 'ftp' is not allowed.",
    "SyntaxError: Failed to construct 'WebSocket': The subprotocol 'a' is duplicated.",
    "TypeError: Failed to construct 'WebSocket': Please use the 'new' operator, this DOM object constructor cannot be called as a function.",
    'TypeError: Illegal invocation',
  ]);
});

test('subclasses construct and connect', async ({ page, server }) => {
  const result = await page.evaluate(async (url) => {
    class TaggedSocket extends WebSocket {
      tag = 'tagged';
    }
    const ws = new TaggedSocket(url);
    await new Promise((resolve) => {
      ws.addEventListener('open', resolve, { once: true });
    });
    const details = {
      isTaggedSocket: ws instanceof TaggedSocket,
      isWebSocket: ws instanceof WebSocket,
      tag: ws.tag,
    };
    ws.close(4000, 'subclass');
    return details;
  }, server.getWsUrl('/subclass'));
  expect(result).toEqual({ isTaggedSocket: true, isWebSocket: true, tag: 'tagged' });
  const serverSocket = await server.waitForConnection();
  expect(serverSocket.path).toBe('/subclass');
  expect(await serverSocket.waitForClose()).toEqual({ code: 4000, reason: 'subclass' });
});

test('send with a Symbol, or a value that converts to one, throws the native error', async ({
  client,
  server,
}) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  const result = await (
    await clientSocket.getHandle()
  ).evaluate((ws) => {
    const attempt = (data: unknown) => {
      try {
        ws.send(data as string);
        return 'no error';
      } catch (caught) {
        return `${(caught as Error).name}: ${(caught as Error).message}`;
      }
    };
    let toPrimitiveCalls = 0;
    const errors = [
      attempt(Symbol('data')),
      attempt({
        [Symbol.toPrimitive]() {
          toPrimitiveCalls++;
          return Symbol('converted');
        },
      }),
    ];
    ws.send('after');
    return { errors, toPrimitiveCalls };
  });
  const symbolError =
    "TypeError: Failed to execute 'send' on 'WebSocket': Cannot convert a Symbol value to a string";
  expect(result).toEqual({ errors: [symbolError, symbolError], toPrimitiveCalls: 1 });
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'after' });
});

test('send while connecting converts the value once, then throws', async ({ client, server }) => {
  const handshake = server.holdNextHandshake();
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const result = await (
    await clientSocket.getHandle()
  ).evaluate((ws) => {
    let calls = 0;
    const value = {
      toString() {
        calls++;
        return 'too early';
      },
    };
    let error = 'no error';
    try {
      ws.send(value as unknown as string);
    } catch (caught) {
      error = (caught as Error).name;
    }
    return { calls, error };
  });
  expect(result).toEqual({ calls: 1, error: 'InvalidStateError' });
  handshake.release();
  await server.waitForConnection();
  await clientSocket.waitForOpen();
});
