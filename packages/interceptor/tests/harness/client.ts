import type { Page } from '@playwright/test';
import { type ClientSocketRecorder, createClientSocket } from './clientSocket';
import { createPatchScript } from './interceptorBundle';
import {
  flushPageEvents,
  installPageHelpers,
  isPatchInstalled,
  openSocketInPage,
} from './pageScripts';
import type { ConsumerEvent, PageSocketEvent } from './pageTypes';
import type { HttpUrl, OnError, TestClient } from './types';

export type StartClientArgs = {
  page: Page;
  httpUrl: HttpUrl;
  /** The interceptor bundle to patch the page with, or `undefined` to leave it native. */
  interceptorBundle: string | undefined;
  onError: OnError;
};

export type ConsumerListener = (event: ConsumerEvent) => void;

export type Client = {
  client: TestClient;
  /**
   * Routes the harness consumer's reports to `listener`. Until this is called, consumer
   * errors fail the test and every other report is ignored.
   */
  setConsumerListener: (listener: ConsumerListener) => void;
  /** Resolves once every event the page has reported so far has reached Node. */
  flushPageEvents: () => Promise<void>;
  /** Errors for messages any page socket received that the test never read. */
  findUnreadMessages: () => Promise<Error[]>;
};

/** Sets up the page (bindings, optional patch) and opens it at `httpUrl`. */
export async function startClient({
  page,
  httpUrl,
  interceptorBundle,
  onError,
}: StartClientArgs): Promise<Client> {
  const recorders = new Map<number, ClientSocketRecorder>();
  let nextSocketId = 0;
  let consumerListener: ConsumerListener = (event) => {
    if (event.type === 'error') {
      onError(new Error(`interceptor reported a consumer error: ${event.message}`));
    }
  };

  page.on('pageerror', onError);
  // The binding names must match `HarnessWindow` in `pageTypes.ts`.
  await page.exposeFunction('__harnessEmit', (socketId: number, event: PageSocketEvent) => {
    recorders.get(socketId)?.record(event);
  });
  await page.exposeFunction('__harnessConsumerEmit', (event: ConsumerEvent) => {
    consumerListener(event);
  });

  await page.addInitScript(installPageHelpers);
  if (interceptorBundle !== undefined) {
    await page.addInitScript({ content: createPatchScript(interceptorBundle) });
  }
  await page.goto(httpUrl);
  if (interceptorBundle !== undefined && !(await page.evaluate(isPatchInstalled))) {
    throw new Error('the interceptor patch was not installed in the page');
  }

  const flush = async () => {
    if (!page.isClosed()) {
      await page.evaluate(flushPageEvents);
    }
  };

  const client: TestClient = {
    async openSocket(url, options = {}) {
      const socketId = nextSocketId++;
      const { clientSocket, recorder } = createClientSocket({ page, socketId, url, onError });
      // Registered before the socket exists, so no event can arrive without a recorder.
      recorders.set(socketId, recorder);
      await page.evaluate(openSocketInPage, { id: socketId, url, binaryType: options.binaryType });
      return clientSocket;
    },
  };

  return {
    client,
    setConsumerListener(listener) {
      consumerListener = listener;
    },
    flushPageEvents: flush,
    async findUnreadMessages() {
      await flush();
      return [...recorders.values()].flatMap((recorder) => recorder.findUnreadMessages());
    },
  };
}
