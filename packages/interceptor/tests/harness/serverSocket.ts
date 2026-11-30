import type { WebSocket as ServerWebSocket } from 'ws';
import { createAsyncQueue, createSignal } from './async';
import { getUnreadMessageErrors } from './errors';
import type {
  OnError,
  ReceivedMessage,
  RequestPath,
  ServerCloseDetails,
  ServerSocket,
  SocketLabel,
} from './types';

export type CreateServerSocketArgs = {
  websocket: ServerWebSocket;
  /** The upgrade request's target: its path, plus its query if it has one. */
  path: RequestPath;
  onError: OnError;
};

export type CreatedServerSocket = {
  /** Handed to the test. */
  serverSocket: ServerSocket;
  /** Errors for messages this socket received that the test never read. */
  findUnreadMessages: () => Error[];
};

/** Wraps the server's end of one connection and starts recording its events. */
export function createServerSocket({
  websocket,
  path,
  onError,
}: CreateServerSocketArgs): CreatedServerSocket {
  const label: SocketLabel = `server_socket_${path}`;
  const messages = createAsyncQueue<ReceivedMessage>();
  const closed = createSignal<ServerCloseDetails>();

  websocket.on('message', (data, isBinary) => {
    // With ws's default `binaryType` ('nodebuffer'), every message arrives as a single Buffer.
    const buffer = data as Buffer;
    if (isBinary) {
      messages.push({ type: 'binary', data: [...buffer] });
    } else {
      messages.push({ type: 'text', data: buffer.toString('utf8') });
    }
  });
  websocket.on('close', (code, reasonBuffer) => {
    const reason = reasonBuffer.toString();
    messages.end(
      `${label} closed before receiving another message: ${JSON.stringify({ code, reason })}`,
    );
    closed.resolve({ code, reason });
  });
  websocket.on('error', onError);

  const serverSocket: ServerSocket = {
    path,
    send(data) {
      websocket.send(typeof data === 'string' ? data : Buffer.from(data), (error) => {
        if (error) {
          onError(error);
        }
      });
    },
    close(options = {}) {
      if (options.code === undefined && options.reason !== undefined) {
        throw new Error(`${label} can't close with a reason but no code`);
      }
      websocket.close(options.code, options.reason);
    },
    waitForMessage: messages.next,
    waitForClose: closed.wait,
  };

  return {
    serverSocket,
    findUnreadMessages: () => getUnreadMessageErrors({ label, messages: messages.unread() }),
  };
}
