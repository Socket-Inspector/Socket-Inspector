import type { JSHandle } from '@playwright/test';
import type {
  ActionResult,
  CloseDetails,
  CloseError,
  InterceptedMessage,
  SendError,
} from '../../src';
import type {
  BinaryData,
  ClientCloseDetails,
  ClientReceivedMessage,
  HarnessConsumer,
  TimelineEntry,
} from './pageTypes';

export type {
  BinaryData,
  ClientCloseDetails,
  ClientReceivedMessage,
  HarnessConsumer,
  TimelineEntry,
} from './pageTypes';

// #region Client side (browser page)
export type TestClient = {
  /**
   * Runs `new WebSocket(url)` in the page and starts recording its events.
   * Resolves right after the constructor returns, without waiting for `open`.
   */
  openSocket: (url: WsUrl, options?: OpenSocketOptions) => Promise<ClientSocket>;
};

export type OpenSocketOptions = {
  /** Set on the socket right after it's constructed. Defaults to the native `'blob'`. */
  binaryType?: BinaryType;
};

/** Node-side handle to a WebSocket living in the page. Each method round-trips to the page. */
export type ClientSocket = {
  /** Calls `send(data)` in the page. Rejects if the page's `send` throws. */
  send: (data: string | BinaryData) => Promise<void>;
  /** Calls `close(code, reason)` in the page, passing only the fields that are set. */
  close: (options?: CloseOptions) => Promise<void>;
  /** Resolves once the page's `open` event has fired. */
  waitForOpen: () => Promise<void>;
  /** Resolves with the next `message` event the page received that wasn't already returned. */
  waitForMessage: () => Promise<ClientReceivedMessage>;
  /** Resolves once the page's `error` event has fired. */
  waitForError: () => Promise<void>;
  /** Resolves with the page's `close` event. */
  waitForClose: () => Promise<ClientCloseDetails>;
  /** The page's `WebSocket` instance, for checks the methods above don't cover. */
  getHandle: () => Promise<JSHandle<WebSocket>>;
};

// #endregion

// #region Server side (Node)
export type TestServer = {
  /** Origin the page is served from, e.g. `http://127.0.0.1:54321/`. */
  readonly httpUrl: HttpUrl;
  /** WebSocket URL for `path` on this server, e.g. `ws://127.0.0.1:54321/socket`. */
  getWsUrl: (path: RequestPath) => WsUrl;
  /**
   * Resolves on the server's `connection` event (the server has accepted the handshake)
   * with the next socket not already returned by a previous call, waiting if necessary.
   */
  waitForConnection: () => Promise<ServerSocket>;
  /**
   * Holds the next WebSocket upgrade request once it arrives, so the page's socket stays
   * `CONNECTING` until `release()` is called. The server then completes the handshake.
   */
  holdNextHandshake: () => HeldHandshake;
  /** Answers the next WebSocket upgrade request with `403 Forbidden`, failing the handshake. */
  rejectNextHandshake: () => void;
};

export type HeldHandshake = {
  /** Lets the held handshake complete. */
  release: () => void;
};

/** The server's end of one WebSocket connection. */
export type ServerSocket = {
  /** The upgrade request's target: its path, plus its query if it has one, e.g. `/socket?id=1`. */
  readonly path: RequestPath;
  /** Sends a text message, or a binary message with these bytes, to the page. */
  send: (data: string | number[]) => void;
  /** Closes the connection from the server side. */
  close: (options?: CloseOptions) => void;
  /** Resolves with the next message not already returned by a previous call. */
  waitForMessage: () => Promise<ReceivedMessage>;
  /** Resolves once the connection is closed, with the code and reason the server received. */
  waitForClose: () => Promise<ServerCloseDetails>;
};

export type ServerCloseDetails = {
  code: number;
  reason: string;
};
// #endregion

// #region Interceptor (the consumer installed in the page)
export type TestInterceptor = {
  /**
   * Resolves with the next socket the consumer's `onSocket` received that wasn't already
   * returned, in construction order.
   */
  waitForSocket: () => Promise<TestInterceptedSocket>;
  /** Resolves with the message of the next error the interceptor sent to `onError`. */
  waitForError: () => Promise<string>;
  /** Every page and interceptor event so far, in the order they happened in the page. */
  readTimeline: () => Promise<TimelineEntry[]>;
  /**
   * Runs `pageFunction` in the page with the harness consumer, e.g. to set `hooks`.
   * Like `page.evaluate`, `pageFunction` must be self-contained.
   */
  evaluate: <R, Arg>(
    pageFunction: (consumer: HarnessConsumer, arg: Arg) => R | Promise<R>,
    arg: Arg,
  ) => Promise<R>;
};

/** Node-side handle to one `InterceptedSocket` the consumer received. */
export type TestInterceptedSocket = {
  /** The consumer's index for the socket, in construction order. */
  readonly id: number;
  /** `InterceptedSocket#url` as `onSocket` saw it. */
  readonly url: string;
  /** `InterceptedSocket#readyState` as `onSocket` saw it. */
  readonly readyStateInOnSocket: number;
  readyState: () => Promise<number>;
  /** Resolves once `onOpen` has been called. */
  waitForOpen: () => Promise<void>;
  /** Resolves with the next message `onMessage` received that wasn't already returned. */
  waitForMessage: () => Promise<InterceptedMessage>;
  /** Resolves with what `onClose` received. */
  waitForClose: () => Promise<CloseDetails>;
  /** While blocking, the consumer's `onMessage` returns `'block'`. */
  setBlocking: (blocking: boolean) => Promise<void>;
  sendToServer: (data: string | BinaryData) => Promise<ActionResult<SendError>>;
  /** Binary data is always passed to `sendToClient` as an `ArrayBuffer`. */
  sendToClient: (data: string | number[]) => Promise<ActionResult<SendError>>;
  /** Passed through as is, so tests can pass invalid values. */
  close: (options?: InterceptorCloseOptions) => Promise<ActionResult<CloseError>>;
};

export type InterceptorCloseOptions = {
  code?: unknown;
  reason?: unknown;
};

// #endregion

// #region Shared
export type HttpUrl = `http://${string}`;

export type WsUrl = `ws://${string}`;

/** A request target: a path starting with `/`, optionally followed by a query, e.g. `/socket` or `/socket?id=1`. */
export type RequestPath = `/${string}`;

/** Names one end of a connection in harness errors. */
export type SocketLabel =
  | `client_socket_${WsUrl}`
  | `server_socket_${RequestPath}`
  | `intercepted_socket_${number}`;

export type CloseOptions =
  | { code?: undefined; reason?: undefined }
  | { code: number; reason?: string };

/** A message as the server received it. */
export type ReceivedMessage = { type: 'text'; data: string } | { type: 'binary'; data: number[] };

export type OnError = (error: Error) => void;
// #endregion
