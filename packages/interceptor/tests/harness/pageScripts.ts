/**
 * Functions that run inside the page, passed to `page.evaluate` or `page.addInitScript`.
 * Playwright serializes each one as source text, so they must be self-contained: no
 * imports, no references to anything else in this module. Only types are shared with Node.
 */
import type { ActionResult, CloseError, CloseOptions, SendError } from '../../src';
import type {
  BinaryData,
  HarnessConsumer,
  HarnessWindow,
  PageSocketEvent,
  TimelineEntry,
} from './pageTypes';
import type { InterceptorCloseOptions, WsUrl } from './types';

/** Init script for every page, patched or not. Runs before any page script. */
export function installPageHelpers(): void {
  const harnessWindow = window as unknown as HarnessWindow;
  harnessWindow.__harnessCreateBinary = ({ bytes, as }) => {
    if (as === 'arraybuffer') {
      return new Uint8Array(bytes).buffer;
    }
    if (as === 'blob') {
      return new Blob([new Uint8Array(bytes)]);
    }
    // A view into the middle of a larger buffer. The padding must never be sent.
    const padding = 2;
    const padded = new Uint8Array(bytes.length + 2 * padding).fill(0xee);
    padded.set(bytes, padding);
    if (as === 'typedarray') {
      return padded.subarray(padding, padding + bytes.length);
    }
    return new DataView(padded.buffer, padding, bytes.length);
  };
}

export function isPatchInstalled(): boolean {
  return (window as unknown as HarnessWindow).__harnessPatch !== undefined;
}

export type OpenSocketInPageArgs = {
  /** Harness socket id, chosen by Node. */
  id: number;
  url: WsUrl;
  binaryType: BinaryType | undefined;
};

/** Constructs a socket and reports its events to Node through `__harnessEmit`. */
export function openSocketInPage({ id, url, binaryType }: OpenSocketInPageArgs): void {
  const harnessWindow = window as unknown as HarnessWindow;
  const queues = (harnessWindow.__harnessEmitQueues ??= new Map());
  const timeline = (harnessWindow.__harnessTimeline ??= []);
  // Reports reach Node in event order, even when a `Blob` has to be read first.
  const emit = (event: PageSocketEvent | Promise<PageSocketEvent>) => {
    const previous = queues.get(id) ?? Promise.resolve();
    const next = previous.then(async () => harnessWindow.__harnessEmit(id, await event));
    queues.set(
      id,
      next.catch(() => {}),
    );
  };
  const readBlob = async (blob: Blob): Promise<PageSocketEvent> => ({
    type: 'message',
    message: {
      type: 'binary',
      data: [...new Uint8Array(await blob.arrayBuffer())],
      binaryType: 'blob',
    },
  });

  const socket = new WebSocket(url);
  timeline.push('page:constructed');
  if (binaryType !== undefined) {
    socket.binaryType = binaryType;
  }
  harnessWindow.__harnessSockets ??= new Map();
  harnessWindow.__harnessSockets.set(id, socket);

  socket.addEventListener('open', () => {
    timeline.push('page:open');
    emit({ type: 'open' });
  });
  socket.addEventListener('message', (event: MessageEvent<unknown>) => {
    timeline.push('page:message');
    const { data } = event;
    if (typeof data === 'string') {
      emit({ type: 'message', message: { type: 'text', data } });
    } else if (data instanceof Blob) {
      emit(readBlob(data));
    } else {
      const bytes = [...new Uint8Array(data as ArrayBuffer)];
      emit({
        type: 'message',
        message: { type: 'binary', data: bytes, binaryType: 'arraybuffer' },
      });
    }
  });
  socket.addEventListener('error', () => {
    timeline.push('page:error');
    emit({ type: 'error' });
  });
  socket.addEventListener('close', (event) => {
    timeline.push('page:close');
    emit({ type: 'close', code: event.code, reason: event.reason, wasClean: event.wasClean });
  });
}

export type PageSocketArgs = {
  id: number;
};

export function getSocketInPage({ id }: PageSocketArgs): WebSocket {
  const socket = (window as unknown as HarnessWindow).__harnessSockets?.get(id);
  if (!socket) {
    throw new Error(`harness has no page socket with id ${id}`);
  }
  return socket;
}

export type SendInPageArgs = {
  id: number;
  data: string | BinaryData;
};

export function sendInPage({ id, data }: SendInPageArgs): void {
  const harnessWindow = window as unknown as HarnessWindow;
  const socket = harnessWindow.__harnessSockets?.get(id);
  if (!socket) {
    throw new Error(`harness has no page socket with id ${id}`);
  }
  socket.send(typeof data === 'string' ? data : harnessWindow.__harnessCreateBinary(data));
}

export type CloseInPageArgs = {
  id: number;
  /** Left out of the `close()` call when `undefined`. */
  code: number | undefined;
  /** Left out of the `close()` call when `undefined`. */
  reason: string | undefined;
};

export function closeInPage({ id, code, reason }: CloseInPageArgs): void {
  const socket = (window as unknown as HarnessWindow).__harnessSockets?.get(id);
  if (!socket) {
    throw new Error(`harness has no page socket with id ${id}`);
  }
  if (code === undefined && reason === undefined) {
    socket.close();
  } else if (reason === undefined) {
    socket.close(code);
  } else {
    socket.close(code, reason);
  }
}

/**
 * Resolves once every report the page has started has reached Node. Bindings and the
 * evaluate result share one ordered channel, and each report resolves only after Node
 * has handled it.
 */
export async function flushPageEvents(): Promise<void> {
  const queues = (window as unknown as HarnessWindow).__harnessEmitQueues;
  await Promise.all(queues ? [...queues.values()] : []);
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

export function readTimelineInPage(): TimelineEntry[] {
  return [...((window as unknown as HarnessWindow).__harnessTimeline ?? [])];
}

// #region Harness consumer actions
export function getConsumerInPage(): HarnessConsumer {
  const consumer = (window as unknown as HarnessWindow).__harnessConsumer;
  if (!consumer) {
    throw new Error('the page is not patched, so there is no harness consumer');
  }
  return consumer;
}

export type InterceptedSocketArgs = {
  /** Consumer socket id. */
  id: number;
};

export function readInterceptedReadyStateInPage({ id }: InterceptedSocketArgs): number {
  const socket = (window as unknown as HarnessWindow).__harnessConsumer?.sockets[id];
  if (!socket) {
    throw new Error(`harness consumer has no socket with id ${id}`);
  }
  return socket.readyState;
}

export type SetBlockingInPageArgs = {
  id: number;
  blocking: boolean;
};

export function setBlockingInPage({ id, blocking }: SetBlockingInPageArgs): void {
  const consumer = (window as unknown as HarnessWindow).__harnessConsumer;
  if (!consumer) {
    throw new Error('the page is not patched, so there is no harness consumer');
  }
  if (blocking) {
    consumer.blocking.add(id);
  } else {
    consumer.blocking.delete(id);
  }
}

export type SendToServerInPageArgs = {
  id: number;
  data: string | BinaryData;
};

export function sendToServerInPage({ id, data }: SendToServerInPageArgs): ActionResult<SendError> {
  const harnessWindow = window as unknown as HarnessWindow;
  const socket = harnessWindow.__harnessConsumer?.sockets[id];
  if (!socket) {
    throw new Error(`harness consumer has no socket with id ${id}`);
  }
  return socket.sendToServer(
    typeof data === 'string' ? data : harnessWindow.__harnessCreateBinary(data),
  );
}

export type SendToClientInPageArgs = {
  id: number;
  data: string | number[];
};

export function sendToClientInPage({ id, data }: SendToClientInPageArgs): ActionResult<SendError> {
  const socket = (window as unknown as HarnessWindow).__harnessConsumer?.sockets[id];
  if (!socket) {
    throw new Error(`harness consumer has no socket with id ${id}`);
  }
  return socket.sendToClient(typeof data === 'string' ? data : new Uint8Array(data).buffer);
}

export type CloseInterceptedInPageArgs = {
  id: number;
  options: InterceptorCloseOptions | undefined;
};

export function closeInterceptedInPage({
  id,
  options,
}: CloseInterceptedInPageArgs): ActionResult<CloseError> {
  const socket = (window as unknown as HarnessWindow).__harnessConsumer?.sockets[id];
  if (!socket) {
    throw new Error(`harness consumer has no socket with id ${id}`);
  }
  return socket.close(options as CloseOptions | undefined);
}
// #endregion
