import type { CallbackGuard } from './callbackGuard';
import {
  ABNORMAL_CLOSURE_CODE,
  DEFAULT_CLOSE_CODE,
  isClientSendableCloseCode,
  validateClose,
} from './closeValidation';
import type { NamedListener, NativeCloseDetails, Natives } from './natives';
import type {
  ActionResult,
  CloseDetails,
  CloseError,
  InterceptedMessage,
  InterceptedSocket,
  MessageDecision,
  MessageDirection,
  PatchOptions,
  SendError,
  SocketObserver,
} from './types';

const OPEN = 1;
const CLOSING = 2;
const CLOSED = 3;

/** State shared by every socket one `patchWebSocket` call tracks. */
export type PatchSession = {
  natives: Natives;
  guard: CallbackGuard;
  onSocket: PatchOptions['onSocket'];
  /** Set by `restore()`. Every handle from this patch then returns `DETACHED`. */
  detached: boolean;
  /** Sockets that haven't closed yet, so the send hook and `restore()` can find them. */
  liveSockets: Map<WebSocket, TrackedSocket>;
};

export type TrackedSocket = {
  /** Runs in place of native `send` when the page calls `send()` on this socket. */
  handleSend: (args: readonly unknown[]) => void;
  /** Removes the interceptor's listeners, leaving a plain native socket. For `restore()`. */
  detach: () => void;
};

export type TrackSocketArgs = {
  socket: WebSocket;
  session: PatchSession;
};

type CloseOverride = {
  code: number;
  reason: string;
};

/**
 * Starts tracking a socket the page just constructed. Runs inside the constructor trap,
 * so the interceptor's listeners are registered before the page can add any, and
 * `onSocket` runs before the constructor returns.
 */
export function trackSocket({ socket, session }: TrackSocketArgs): void {
  const { natives, guard } = session;
  const url = natives.url(socket);
  let observer: SocketObserver | undefined;
  /** Set by a consumer `close()`. Replaces what the page's `close` event reports. */
  let closeOverride: CloseOverride | undefined;

  const decide = (message: InterceptedMessage): MessageDecision => {
    const decision = guard.run(() => observer?.onMessage?.(message));
    // A missing or throwing `onMessage`, or any value other than exactly 'block', passes.
    return decision === 'block' ? 'block' : 'pass';
  };

  const listeners: NamedListener[] = [
    {
      type: 'open',
      listener(event) {
        if (!event.isTrusted) {
          return;
        }
        guard.run(() => {
          observer?.onOpen?.();
        });
      },
    },
    {
      type: 'message',
      listener(event) {
        // Untrusted events are ones the page dispatched itself, or `sendToClient` injections.
        if (!event.isTrusted) {
          return;
        }
        const message = describeIncoming({ natives, data: natives.messageData(event) });
        if (decide(message) === 'block') {
          natives.stopImmediatePropagation(event);
        }
      },
    },
    {
      type: 'close',
      listener(event) {
        // Untrusted events include the rewritten close this listener dispatches below.
        if (!event.isTrusted) {
          return;
        }
        const override = closeOverride;
        const details = getCloseDetails({ native: natives.closeEventDetails(event), override });
        const closingObserver = observer;
        stopTracking();
        if (override) {
          natives.stopImmediatePropagation(event);
        }
        guard.run(() => {
          closingObserver?.onClose?.({ ...details });
        });
        if (override) {
          natives.dispatchEvent(socket, natives.createCloseEvent(details));
        }
      },
    },
  ];

  const stopTracking = () => {
    for (const listener of listeners) {
      natives.removeEventListener(socket, listener);
    }
    observer = undefined;
    session.liveSockets.delete(socket);
  };

  const getSendError = (): SendError | undefined => {
    if (session.detached) {
      return 'DETACHED';
    }
    if (natives.readyState(socket) !== OPEN) {
      return 'NOT_OPEN';
    }
    return undefined;
  };

  const handle: InterceptedSocket = Object.freeze({
    url,
    get readyState() {
      return natives.readyState(socket);
    },
    sendToServer(data): ActionResult<SendError> {
      const error = getSendError();
      if (error) {
        return { ok: false, error };
      }
      // The captured native `send`, so the send hook (and blocking) never sees it.
      natives.send(socket, [data]);
      return { ok: true };
    },
    sendToClient(data): ActionResult<SendError> {
      const payload =
        typeof data === 'string' ? data.toWellFormed() : natives.copyArrayBuffer(data);
      const error = getSendError();
      if (error) {
        return { ok: false, error };
      }
      const messageData =
        typeof payload !== 'string' && natives.binaryType(socket) === 'blob'
          ? natives.createBlob([payload])
          : payload;
      // Untrusted, so the interceptor's own message listener skips it.
      natives.dispatchEvent(
        socket,
        natives.createMessageEvent({ data: messageData, origin: natives.origin(url) }),
      );
      return { ok: true };
    },
    close(options): ActionResult<CloseError> {
      if (session.detached) {
        return { ok: false, error: 'DETACHED' };
      }
      const readyState = natives.readyState(socket);
      if (readyState === CLOSING || readyState === CLOSED) {
        return { ok: false, error: 'ALREADY_CLOSING' };
      }
      const validated = validateClose({
        code: options?.code ?? DEFAULT_CLOSE_CODE,
        reason: options?.reason ?? '',
      });
      if (!validated.ok) {
        return { ok: false, error: validated.error };
      }
      const { code, reason } = validated;
      closeOverride = { code, reason };
      // For a code the page couldn't send (e.g. 1008), the server sees a close with no
      // status rather than a normal closure.
      natives.close(socket, isClientSendableCloseCode(code) ? [code, reason] : []);
      return { ok: true };
    },
  });

  const trackedSocket: TrackedSocket = {
    handleSend(args) {
      if (args.length === 0) {
        // Native throws.
        natives.send(socket, args);
        return;
      }
      // Like native, convert the argument before checking `readyState`. The conversion can
      // run page code (a custom `toString`) that changes the state, e.g. by closing.
      const outgoing = describeOutgoing({ natives, data: args[0] });
      const sendArgs = outgoing.sendArgs ?? args;
      if (!outgoing.message || natives.readyState(socket) !== OPEN) {
        // Native throws (a rejected argument, or CONNECTING) or discards (CLOSING, CLOSED).
        // Either way nothing reaches the server, so there's nothing to report.
        natives.send(socket, sendArgs);
        return;
      }
      if (decide(outgoing.message) === 'block') {
        return;
      }
      natives.send(socket, sendArgs);
    },
    detach() {
      stopTracking();
    },
  };

  for (const listener of listeners) {
    natives.addEventListener(socket, listener);
  }
  session.liveSockets.set(socket, trackedSocket);

  const result = guard.run(() => session.onSocket(handle));
  // `onSocket` may have called `restore()`, or the socket may already be closed.
  if (!session.detached && session.liveSockets.has(socket)) {
    observer = typeof result === 'object' && result !== null ? result : undefined;
  }
}

type GetCloseDetailsArgs = {
  native: NativeCloseDetails;
  override: CloseOverride | undefined;
};

function getCloseDetails({ native, override }: GetCloseDetailsArgs): CloseDetails {
  if (!override) {
    return native;
  }
  return {
    code: override.code,
    reason: override.reason,
    wasClean: override.code === ABNORMAL_CLOSURE_CODE ? false : native.wasClean,
  };
}

type DescribeArgs = {
  natives: Natives;
  data: unknown;
};

function describeIncoming({ natives, data }: DescribeArgs): InterceptedMessage {
  const direction: MessageDirection = 'server-to-client';
  if (typeof data === 'string') {
    return { direction, type: 'text', data };
  }
  // A `Blob` or `ArrayBuffer`, depending on the page's `binaryType`.
  const binary = natives.inspectBinary(data);
  return {
    direction,
    type: 'binary',
    byteLength: binary.kind === 'binary' ? binary.byteLength : 0,
  };
}

type OutgoingMessage = {
  /**
   * What the consumer is told the server will receive, or `undefined` if native `send`
   * will throw on the argument.
   */
  message: InterceptedMessage | undefined;
  /** Arguments for native `send`, when not the page's own. */
  sendArgs?: readonly unknown[];
};

/** Describes `send()`'s argument the way native `send` will treat it. */
function describeOutgoing({ natives, data }: DescribeArgs): OutgoingMessage {
  const direction: MessageDirection = 'client-to-server';
  if (typeof data === 'string') {
    // WebIDL `USVString` conversion: lone surrogates are sent as U+FFFD.
    return { message: { direction, type: 'text', data: data.toWellFormed() } };
  }
  const binary = natives.inspectBinary(data);
  if (binary.kind === 'binary') {
    return { message: { direction, type: 'binary', byteLength: binary.byteLength } };
  }
  if (binary.kind === 'rejected') {
    return { message: undefined };
  }
  // Anything else is converted to a string, as native does. Native is handed the result,
  // so a custom `toString` runs once, not twice. If the page's conversion code throws,
  // its error reaches the page unchanged, as with native, and nothing is sent.
  const primitive = toPrimitiveOrSymbol(data);
  if (typeof primitive === 'symbol') {
    // Native is handed the symbol, so the page gets native's own `TypeError`.
    return { message: undefined, sendArgs: [primitive] };
  }
  return {
    message: { direction, type: 'text', data: primitive.toWellFormed() },
    sendArgs: [primitive],
  };
}

/**
 * The first step of WebIDL's string conversion: `ToPrimitive` with hint "string", then
 * `ToString` unless the result is a symbol. That's exactly `ToPropertyKey`, which a
 * computed property key performs.
 */
function toPrimitiveOrSymbol(value: unknown): string | symbol {
  const [key] = Reflect.ownKeys({ [value as PropertyKey]: true });
  return key as string | symbol;
}
