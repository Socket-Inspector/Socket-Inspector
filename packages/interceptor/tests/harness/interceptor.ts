import type { Page } from '@playwright/test';
import type { CloseDetails, InterceptedMessage } from '../../src';
import { type AsyncQueue, createAsyncQueue, createSignal } from './async';
import { getUnreadMessageErrors } from './errors';
import {
  closeInterceptedInPage,
  getConsumerInPage,
  readInterceptedReadyStateInPage,
  readTimelineInPage,
  sendToClientInPage,
  sendToServerInPage,
  setBlockingInPage,
} from './pageScripts';
import type { ConsumerEvent, HarnessConsumer } from './pageTypes';
import type { OnError, SocketLabel, TestInterceptedSocket, TestInterceptor } from './types';

export type CreateTestInterceptorArgs = {
  page: Page;
  onError: OnError;
};

export type CreatedTestInterceptor = {
  /** Handed to the test. */
  interceptor: TestInterceptor;
  /** Fed every event the harness consumer reports. */
  record: (event: ConsumerEvent) => void;
  /** Errors for sockets, messages and consumer errors the test never read. */
  findUnread: () => Error[];
};

/** Creates the test's view of the harness consumer running in the page. */
export function createTestInterceptor({
  page,
  onError,
}: CreateTestInterceptorArgs): CreatedTestInterceptor {
  const sockets = createAsyncQueue<TestInterceptedSocket>();
  const consumerErrors = createAsyncQueue<string>();
  const recorders = new Map<number, InterceptedSocketRecorder>();

  const interceptor: TestInterceptor = {
    waitForSocket: sockets.next,
    waitForError: consumerErrors.next,
    async readTimeline() {
      return page.evaluate(readTimelineInPage);
    },
    async evaluate<R, Arg>(
      pageFunction: (consumer: HarnessConsumer, arg: Arg) => R | Promise<R>,
      arg: Arg,
    ): Promise<R> {
      const consumer = await page.evaluateHandle(getConsumerInPage);
      try {
        // Playwright's `Unboxed<Arg>` doesn't line up with a generic `Arg`.
        return (await consumer.evaluate(pageFunction as never, arg)) as R;
      } finally {
        await consumer.dispose();
      }
    },
  };

  return {
    interceptor,
    record(event) {
      if (event.type === 'socket') {
        const { socket, recorder } = createInterceptedSocket({ page, event, onError });
        recorders.set(event.id, recorder);
        sockets.push(socket);
      } else if (event.type === 'error') {
        consumerErrors.push(event.message);
      } else {
        const recorder = recorders.get(event.id);
        if (recorder) {
          recorder.record(event);
        } else {
          onError(new Error(`interceptor reported ${event.type} for unknown socket ${event.id}`));
        }
      }
    },
    findUnread() {
      const errors: Error[] = [];
      const unreadSockets = sockets.unread();
      if (unreadSockets.length > 0) {
        const urls = JSON.stringify(unreadSockets.map((socket) => socket.url));
        errors.push(
          new Error(`interceptor reported sockets waitForSocket() never returned: ${urls}`),
        );
      }
      const unreadErrors = consumerErrors.unread();
      if (unreadErrors.length > 0) {
        const messages = JSON.stringify(unreadErrors);
        errors.push(
          new Error(`interceptor reported consumer errors the test never read: ${messages}`),
        );
      }
      for (const recorder of recorders.values()) {
        errors.push(...recorder.findUnreadMessages());
      }
      return errors;
    },
  };
}

type SocketEvent = Exclude<ConsumerEvent, { type: 'socket' } | { type: 'error' }>;

type InterceptedSocketRecorder = {
  record: (event: SocketEvent) => void;
  findUnreadMessages: () => Error[];
};

type CreateInterceptedSocketArgs = {
  page: Page;
  event: Extract<ConsumerEvent, { type: 'socket' }>;
  onError: OnError;
};

type CreatedInterceptedSocket = {
  socket: TestInterceptedSocket;
  recorder: InterceptedSocketRecorder;
};

/**
 * Also checks the callback guarantees on every test: `onOpen` at most once, `onClose`
 * exactly once and always last.
 */
function createInterceptedSocket({
  page,
  event: { id, url, readyState },
  onError,
}: CreateInterceptedSocketArgs): CreatedInterceptedSocket {
  const label: SocketLabel = `intercepted_socket_${id}`;
  const opened = createSignal<void>();
  const messages: AsyncQueue<InterceptedMessage> = createAsyncQueue();
  const closed = createSignal<CloseDetails>();
  let isOpen = false;
  let closeDetails: string | undefined;

  const recorder: InterceptedSocketRecorder = {
    record(event) {
      if (closeDetails !== undefined) {
        onError(new Error(`${label} got ${event.type} after onClose(${closeDetails})`));
        return;
      }
      if (event.type === 'open') {
        if (isOpen) {
          onError(new Error(`${label} got onOpen twice`));
        }
        isOpen = true;
        opened.resolve();
      } else if (event.type === 'message') {
        messages.push(event.message);
      } else {
        closeDetails = JSON.stringify(event.details);
        opened.fail(`${label} closed before onOpen: ${closeDetails}`);
        messages.end(`${label} closed before another onMessage: ${closeDetails}`);
        closed.resolve(event.details);
      }
    },
    findUnreadMessages: () => getUnreadMessageErrors({ label, messages: messages.unread() }),
  };

  const socket: TestInterceptedSocket = {
    id,
    url,
    readyStateInOnSocket: readyState,
    async readyState() {
      return page.evaluate(readInterceptedReadyStateInPage, { id });
    },
    waitForOpen: opened.wait,
    waitForMessage: messages.next,
    waitForClose: closed.wait,
    async setBlocking(blocking) {
      await page.evaluate(setBlockingInPage, { id, blocking });
    },
    async sendToServer(data) {
      return page.evaluate(sendToServerInPage, { id, data });
    },
    async sendToClient(data) {
      return page.evaluate(sendToClientInPage, { id, data });
    },
    async close(options) {
      return page.evaluate(closeInterceptedInPage, { id, options });
    },
  };

  return { socket, recorder };
}
