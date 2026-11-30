/**
 * The Web API members the interceptor uses, captured from the target window when it's
 * patched. The patch runs before any page script, so these are the browser's own
 * implementations. Calling the captured versions means a later wrapper that the page or
 * another extension puts on, say, `EventTarget.prototype.addEventListener` never sees
 * the interceptor's calls, and a subclass that overrides `url` can't change what the
 * consumer is told.
 *
 * JavaScript built-ins (`Reflect`, `String.prototype`, ...) are not captured. A page that
 * breaks those breaks itself.
 */
export type Natives = {
  /** The constructor being wrapped. */
  WebSocket: typeof WebSocket;
  /** The original `WebSocket.prototype.send` function, wrapped by the send hook. */
  sendFunction: WebSocket['send'];
  send: (socket: WebSocket, args: readonly unknown[]) => void;
  close: (socket: WebSocket, args: NativeCloseArgs) => void;
  readyState: (socket: WebSocket) => number;
  url: (socket: WebSocket) => string;
  binaryType: (socket: WebSocket) => BinaryType;
  addEventListener: (target: EventTarget, listener: NamedListener) => void;
  removeEventListener: (target: EventTarget, listener: NamedListener) => void;
  dispatchEvent: (target: EventTarget, event: Event) => void;
  stopImmediatePropagation: (event: Event) => void;
  messageData: (event: Event) => unknown;
  closeEventDetails: (event: Event) => NativeCloseDetails;
  /** Describes `value` the way `send()` would treat it. */
  inspectBinary: (value: unknown) => BinaryInspection;
  /** Copies an `ArrayBuffer` into a new one from the target window's realm. */
  copyArrayBuffer: (buffer: ArrayBuffer) => ArrayBuffer;
  createBlob: (parts: BlobPart[]) => Blob;
  createMessageEvent: (init: MessageEventInit) => MessageEvent;
  createCloseEvent: (init: CloseEventInit) => CloseEvent;
  /** The serialized origin of a URL, e.g. `ws://example.com:8080`. */
  origin: (url: string) => string;
};

export type NativeCloseArgs = [] | [code: number, reason: string];

export type NamedListener = {
  type: 'open' | 'message' | 'close';
  listener: (event: Event) => void;
};

export type NativeCloseDetails = {
  code: number;
  reason: string;
  wasClean: boolean;
};

export type BinaryInspection =
  /** `send()` would send it as a binary frame of this size. */
  | { kind: 'binary'; byteLength: number }
  /** `send()` would reject it: a shared or resizable buffer, or a view on one. */
  | { kind: 'rejected' }
  /** Not binary: `send()` would convert it to a string. */
  | { kind: 'not-binary' };

export function captureNatives(targetWindow: Window & typeof globalThis): Natives {
  const {
    WebSocket: NativeWebSocket,
    EventTarget,
    Event,
    MessageEvent,
    CloseEvent,
    Blob,
    URL,
    ArrayBuffer,
    Uint8Array,
    DataView,
  } = targetWindow;
  const socketPrototype = NativeWebSocket.prototype;
  const typedArrayPrototype: object = Object.getPrototypeOf(Uint8Array.prototype);

  const sendFunction = getMethod<WebSocket['send']>(socketPrototype, 'send');
  const closeFunction = getMethod<WebSocket['close']>(socketPrototype, 'close');
  const addEventListener = getMethod<EventTarget['addEventListener']>(
    EventTarget.prototype,
    'addEventListener',
  );
  const removeEventListener = getMethod<EventTarget['removeEventListener']>(
    EventTarget.prototype,
    'removeEventListener',
  );
  const dispatchEvent = getMethod<EventTarget['dispatchEvent']>(
    EventTarget.prototype,
    'dispatchEvent',
  );
  const stopImmediatePropagation = getMethod<Event['stopImmediatePropagation']>(
    Event.prototype,
    'stopImmediatePropagation',
  );

  const readyState = getGetter<number>(socketPrototype, 'readyState');
  const url = getGetter<string>(socketPrototype, 'url');
  const binaryType = getGetter<BinaryType>(socketPrototype, 'binaryType');
  const messageData = getGetter<unknown>(MessageEvent.prototype, 'data');
  const closeCode = getGetter<number>(CloseEvent.prototype, 'code');
  const closeReason = getGetter<string>(CloseEvent.prototype, 'reason');
  const closeWasClean = getGetter<boolean>(CloseEvent.prototype, 'wasClean');
  const urlOrigin = getGetter<string>(URL.prototype, 'origin');
  const arrayBufferByteLength = getGetter<number>(ArrayBuffer.prototype, 'byteLength');
  const arrayBufferResizable = getGetter<boolean>(ArrayBuffer.prototype, 'resizable');
  const typedArrayBuffer = getGetter<ArrayBufferLike>(typedArrayPrototype, 'buffer');
  const typedArrayByteLength = getGetter<number>(typedArrayPrototype, 'byteLength');
  const dataViewBuffer = getGetter<ArrayBufferLike>(DataView.prototype, 'buffer');
  const dataViewByteLength = getGetter<number>(DataView.prototype, 'byteLength');
  const blobSize = getGetter<number>(Blob.prototype, 'size');

  /** `undefined` unless `value` is an `ArrayBuffer` (not a `SharedArrayBuffer`). */
  const tryArrayBufferByteLength = (value: unknown): number | undefined =>
    tryBrandCheck(() => arrayBufferByteLength(value));

  /** Whether `value` is an `ArrayBuffer` that WebIDL accepts: not resizable. */
  const isSendableArrayBuffer = (value: unknown): boolean =>
    tryArrayBufferByteLength(value) !== undefined && !arrayBufferResizable(value);

  /**
   * The `DataView` constructor accepts only an `ArrayBuffer` or a `SharedArrayBuffer`, and
   * checks that before running any page code. This works even where the window has no
   * `SharedArrayBuffer` global: a page that isn't cross-origin isolated can still get a
   * shared buffer from shared `WebAssembly.Memory`.
   */
  const isSharedArrayBuffer = (value: unknown): boolean =>
    tryArrayBufferByteLength(value) === undefined &&
    tryBrandCheck(() => new DataView(value as ArrayBuffer)) !== undefined;

  const inspectView = (view: ArrayBufferView): BinaryInspection => {
    const typedArrayBufferValue = tryBrandCheck(() => typedArrayBuffer(view));
    const isTypedArray = typedArrayBufferValue !== undefined;
    const buffer = typedArrayBufferValue ?? dataViewBuffer(view);
    // Before reading `byteLength`, which throws for an out-of-bounds `DataView`.
    if (!isSendableArrayBuffer(buffer)) {
      return { kind: 'rejected' };
    }
    // A `DataView`'s `byteLength` also throws once its buffer is detached.
    if (arrayBufferByteLength(buffer) === 0) {
      return { kind: 'binary', byteLength: 0 };
    }
    return {
      kind: 'binary',
      byteLength: isTypedArray ? typedArrayByteLength(view) : dataViewByteLength(view),
    };
  };

  return {
    WebSocket: NativeWebSocket,
    sendFunction,
    send(socket, args) {
      Reflect.apply(sendFunction, socket, args);
    },
    close(socket, args) {
      Reflect.apply(closeFunction, socket, args);
    },
    readyState,
    url,
    binaryType,
    addEventListener(target, { type, listener }) {
      Reflect.apply(addEventListener, target, [type, listener]);
    },
    removeEventListener(target, { type, listener }) {
      Reflect.apply(removeEventListener, target, [type, listener]);
    },
    dispatchEvent(target, event) {
      Reflect.apply(dispatchEvent, target, [event]);
    },
    stopImmediatePropagation(event) {
      Reflect.apply(stopImmediatePropagation, event, []);
    },
    messageData,
    closeEventDetails(event) {
      return { code: closeCode(event), reason: closeReason(event), wasClean: closeWasClean(event) };
    },
    inspectBinary(value) {
      const bufferByteLength = tryArrayBufferByteLength(value);
      if (bufferByteLength !== undefined) {
        return arrayBufferResizable(value)
          ? { kind: 'rejected' }
          : { kind: 'binary', byteLength: bufferByteLength };
      }
      if (isSharedArrayBuffer(value)) {
        return { kind: 'rejected' };
      }
      if (ArrayBuffer.isView(value)) {
        return inspectView(value);
      }
      const size = tryBrandCheck(() => blobSize(value));
      if (size !== undefined) {
        return { kind: 'binary', byteLength: size };
      }
      return { kind: 'not-binary' };
    },
    copyArrayBuffer(buffer) {
      const byteLength = tryArrayBufferByteLength(buffer);
      if (byteLength === undefined) {
        throw new TypeError('expected an ArrayBuffer');
      }
      if (byteLength === 0) {
        // Also covers a detached buffer, which reports 0 and can't be viewed.
        return new ArrayBuffer(0);
      }
      // Copying through the target realm's `Uint8Array` allocates the copy in that realm.
      return typedArrayBuffer(new Uint8Array(new Uint8Array(buffer))) as ArrayBuffer;
    },
    createBlob: (parts) => new Blob(parts),
    createMessageEvent: (init) => new MessageEvent('message', init),
    createCloseEvent: (init) => new CloseEvent('close', init),
    origin: (value) => urlOrigin(new URL(value)),
  };
}

function getMethod<T extends (...args: never[]) => unknown>(target: object, key: string): T {
  const value: unknown = Object.getOwnPropertyDescriptor(target, key)?.value;
  if (typeof value !== 'function') {
    throw new TypeError(`patchWebSocket: native ${key} is missing`);
  }
  return value as T;
}

type Getter<T> = (target: unknown) => T;

function getGetter<T>(target: object, key: string): Getter<T> {
  // oxlint-disable-next-line typescript/unbound-method -- always called with `Reflect.apply`
  const get = Object.getOwnPropertyDescriptor(target, key)?.get;
  if (!get) {
    throw new TypeError(`patchWebSocket: native ${key} getter is missing`);
  }
  return (receiver) => Reflect.apply(get, receiver, []) as T;
}

/** Native getters throw a `TypeError` for a receiver of the wrong type. */
function tryBrandCheck<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}
