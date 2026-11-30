import type { Page } from '@playwright/test';
import { createAsyncQueue, createSignal } from './async';
import { getUnreadMessageErrors } from './errors';
import { closeInPage, getSocketInPage, sendInPage } from './pageScripts';
import type { PageSocketEvent } from './pageTypes';
import type {
  ClientCloseDetails,
  ClientReceivedMessage,
  ClientSocket,
  OnError,
  SocketLabel,
  WsUrl,
} from './types';

/** Node-side record of one page socket's events, fed by `__harnessEmit`. */
export type ClientSocketRecorder = {
  record: (event: PageSocketEvent) => void;
  findUnreadMessages: () => Error[];
};

export type CreateClientSocketArgs = {
  page: Page;
  /** The harness's id for the socket, shared with the page (see `openSocketInPage`). */
  socketId: number;
  url: WsUrl;
  onError: OnError;
};

export type CreatedClientSocket = {
  /** Handed to the test. */
  clientSocket: ClientSocket;
  /** Kept by the client, which feeds it the page's events. */
  recorder: ClientSocketRecorder;
};

/** Creates the test's handle for a page socket and the recorder that feeds it. */
export function createClientSocket({
  page,
  socketId,
  url,
  onError,
}: CreateClientSocketArgs): CreatedClientSocket {
  const label: SocketLabel = `client_socket_${url}`;
  const opened = createSignal<void>();
  const errored = createSignal<void>();
  const messages = createAsyncQueue<ClientReceivedMessage>();
  const closed = createSignal<ClientCloseDetails>();
  let closeDetails: string | undefined;

  const recorder: ClientSocketRecorder = {
    record(event) {
      if (closeDetails !== undefined) {
        // Catches a close event the page shouldn't get, such as both the real and a
        // rewritten one.
        onError(new Error(`${label} got a ${event.type} event after closing: ${closeDetails}`));
        return;
      }
      if (event.type === 'open') {
        opened.resolve();
      } else if (event.type === 'message') {
        messages.push(event.message);
      } else if (event.type === 'error') {
        errored.resolve();
      } else {
        const { code, reason, wasClean } = event;
        closeDetails = JSON.stringify({ code, reason, wasClean });
        opened.fail(`${label} closed before it opened: ${closeDetails}`);
        errored.fail(`${label} closed without an error event: ${closeDetails}`);
        messages.end(`${label} closed before receiving another message: ${closeDetails}`);
        closed.resolve({ code, reason, wasClean });
      }
    },
    findUnreadMessages: () => getUnreadMessageErrors({ label, messages: messages.unread() }),
  };

  const clientSocket: ClientSocket = {
    async send(data) {
      await page.evaluate(sendInPage, { id: socketId, data });
    },
    async close(options = {}) {
      await page.evaluate(closeInPage, {
        id: socketId,
        code: options.code,
        reason: options.reason,
      });
    },
    waitForOpen: opened.wait,
    waitForMessage: messages.next,
    waitForError: errored.wait,
    waitForClose: closed.wait,
    async getHandle() {
      return page.evaluateHandle(getSocketInPage, { id: socketId });
    },
  };

  return { clientSocket, recorder };
}
