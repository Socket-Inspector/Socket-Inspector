import { expect, test } from './harness';

// Launches Chromium without the `SharedArrayBuffer` flag from `playwright.config.ts`, so
// the page is like most real ones: not cross-origin isolated, with no `SharedArrayBuffer`
// global. A page can still get a shared buffer from shared WebAssembly memory.
test.use({ launchOptions: { args: [] } });

test('send rejects a shared buffer even when SharedArrayBuffer is not exposed', async ({
  client,
  server,
}) => {
  const clientSocket = await client.openSocket(server.getWsUrl('/'));
  const serverSocket = await server.waitForConnection();
  await clientSocket.waitForOpen();
  const result = await (
    await clientSocket.getHandle()
  ).evaluate((ws) => {
    const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
    let error = 'no error';
    try {
      ws.send(memory.buffer as unknown as ArrayBuffer);
    } catch (caught) {
      error = `${(caught as Error).name}: ${(caught as Error).message}`;
    }
    ws.send('after');
    return {
      hasSharedArrayBufferGlobal: 'SharedArrayBuffer' in globalThis,
      bufferTag: Object.prototype.toString.call(memory.buffer),
      error,
    };
  });
  expect(result).toEqual({
    hasSharedArrayBufferGlobal: false,
    bufferTag: '[object SharedArrayBuffer]',
    error:
      "TypeError: Failed to execute 'send' on 'WebSocket': parameter 1 is not of type 'ArrayBuffer'.",
  });
  // The first message the server gets is the one sent after the failed send.
  expect(await serverSocket.waitForMessage()).toEqual({ type: 'text', data: 'after' });
});
