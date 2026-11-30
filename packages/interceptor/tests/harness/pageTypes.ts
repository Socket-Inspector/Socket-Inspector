/**
 * Types shared between Node and the code the harness runs inside the page
 * (`pageScripts.ts`, `consumerScript.ts`).
 */
import type {
  CloseDetails,
  InterceptedMessage,
  InterceptedSocket,
  MessageDecision,
  WebSocketPatch,
} from '../../src';
import type * as InterceptorModule from '../../src';

export type ClientCloseDetails = {
  code: number;
  reason: string;
  wasClean: boolean;
};

/** A message as the page received it. */
export type ClientReceivedMessage =
  | { type: 'text'; data: string }
  /** `binaryType` is the kind of object the page got: a `Blob` or an `ArrayBuffer`. */
  | { type: 'binary'; data: number[]; binaryType: BinaryType };

/**
 * Binary data for the page to send, as one of the types `send()` accepts. `typedarray`
 * is a `Uint8Array` view into the middle of a larger buffer, so a hook that sends the
 * whole buffer instead of the view would be caught.
 */
export type BinaryData = {
  bytes: number[];
  as: 'arraybuffer' | 'typedarray' | 'dataview' | 'blob';
};

/** What the page and the harness consumer report, in page order. */
export type TimelineEntry =
  | 'page:constructed'
  | 'page:open'
  | 'page:message'
  | 'page:error'
  | 'page:close'
  | 'interceptor:onSocket'
  | 'interceptor:onOpen'
  | 'interceptor:onMessage'
  | 'interceptor:onClose';

/** What the page reports to Node for each event on one of its sockets. */
export type PageSocketEvent =
  | { type: 'open' }
  | { type: 'message'; message: ClientReceivedMessage }
  | { type: 'error' }
  | ({ type: 'close' } & ClientCloseDetails);

/** What the harness consumer reports to Node for each interceptor callback. */
export type ConsumerEvent =
  | { type: 'socket'; id: number; url: string; readyState: number }
  | { type: 'open'; id: number }
  | { type: 'message'; id: number; message: InterceptedMessage }
  | { type: 'close'; id: number; details: CloseDetails }
  | { type: 'error'; message: string };

/** Optional extra behavior for the harness consumer, run inside each callback. */
export type ConsumerHooks = {
  onSocket?: (socket: InterceptedSocket) => void;
  onOpen?: (socket: InterceptedSocket) => void;
  /** A returned value other than `undefined` replaces the consumer's decision. */
  onMessage?: (socket: InterceptedSocket, message: InterceptedMessage) => unknown;
  onClose?: (socket: InterceptedSocket, details: CloseDetails) => void;
  onError?: (error: unknown) => void;
};

/** The consumer the patch script installs (see `consumerScript.ts`). */
export type HarnessConsumer = {
  /** Every socket `onSocket` received, by consumer id (construction order). */
  sockets: InterceptedSocket[];
  /** Consumer ids whose messages `onMessage` blocks. */
  blocking: Set<number>;
  hooks: ConsumerHooks;
  /** The decision `onMessage` returns, unless a hook overrides it. */
  decide: (id: number) => MessageDecision;
};

/** Globals the harness puts on the page's `window`. The page itself never touches them. */
export type HarnessWindow = Window &
  typeof globalThis & {
    /** Sockets opened through `openSocketInPage`, by harness socket id. */
    __harnessSockets?: Map<number, WebSocket>;
    /** Pending reports to Node, per harness socket id. See `flushPageEvents`. */
    __harnessEmitQueues?: Map<number, Promise<void>>;
    /** Page and interceptor events, in the order they happened. */
    __harnessTimeline?: TimelineEntry[];
    /** Builds the value `send()` is called with for `BinaryData` (see `installPageHelpers`). */
    __harnessCreateBinary: (data: BinaryData) => ArrayBuffer | ArrayBufferView<ArrayBuffer> | Blob;
    /** The interceptor bundle's exports, when the page is patched. */
    __interceptor?: typeof InterceptorModule;
    /** The patch, when the page is patched. */
    __harnessPatch?: WebSocketPatch;
    /** The harness consumer, when the page is patched. */
    __harnessConsumer?: HarnessConsumer;
    /** Node binding, exposed by `startClient`. */
    __harnessEmit: (socketId: number, event: PageSocketEvent) => Promise<void>;
    /** Node binding, exposed by `startClient`. */
    __harnessConsumerEmit: (event: ConsumerEvent) => Promise<void>;
  };
