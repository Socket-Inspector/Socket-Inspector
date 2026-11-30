import { createCallbackGuard } from './callbackGuard';
import { captureNatives } from './natives';
import { type PatchSession, type TrackedSocket, trackSocket } from './trackSocket';
import type { PatchOptions, WebSocketPatch } from './types';

/** Tracked here rather than with a marker on the window, so nothing is written onto it. */
const patchedWindows = new WeakSet<Window>();

/**
 * Patches `targetWindow.WebSocket` so every socket the page constructs afterwards is
 * observed. Synchronous: when it returns, the patch is in place.
 *
 * The page still gets the browser's own `WebSocket` instance. Watching changes nothing:
 * only the consumer's explicit actions (blocking a message, `sendToServer`,
 * `sendToClient`, `close`) change what the page or the server sees.
 */
export function patchWebSocket(
  targetWindow: Window & typeof globalThis,
  options: PatchOptions,
): WebSocketPatch {
  if (patchedWindows.has(targetWindow)) {
    throw new Error('patchWebSocket: this window is already patched');
  }
  if (typeof options.onSocket !== 'function') {
    throw new TypeError('patchWebSocket: options.onSocket must be a function');
  }

  const natives = captureNatives(targetWindow);
  const session: PatchSession = {
    natives,
    guard: createCallbackGuard(options.onError),
    onSocket: options.onSocket,
    detached: false,
    liveSockets: new Map<WebSocket, TrackedSocket>(),
  };

  // Traps only `construct`, so everything else (`prototype`, the static constants, `name`,
  // `length`, calling without `new`) reaches the native constructor unchanged.
  const WebSocketProxy = new Proxy(natives.WebSocket, {
    construct(target, args, newTarget) {
      // A native error (invalid URL, bad protocols) reaches the page unchanged, and the
      // consumer never hears about the socket. `newTarget` keeps subclassing working.
      const socket = Reflect.construct(target, args, newTarget) as WebSocket;
      if (!session.detached) {
        trackSocket({ socket, session });
      }
      return socket;
    },
  });

  // Traps only `apply`, so `name`, `length` and the call signature are native's.
  const sendProxy = new Proxy(natives.sendFunction, {
    apply(target, thisArg, args) {
      const trackedSocket = session.detached
        ? undefined
        : session.liveSockets.get(thisArg as WebSocket);
      if (!trackedSocket) {
        // Untracked sockets and non-socket receivers behave (and throw) exactly as before.
        return Reflect.apply(target, thisArg, args);
      }
      trackedSocket.handleSend(args);
      return undefined;
    },
  });

  const prototype = natives.WebSocket.prototype;
  const replacements = [
    replaceValue({ target: targetWindow, key: 'WebSocket', value: WebSocketProxy }),
    replaceValue({ target: prototype, key: 'send', value: sendProxy }),
    // So `socket.constructor === WebSocket` still holds for the page.
    replaceValue({ target: prototype, key: 'constructor', value: WebSocketProxy }),
  ];
  for (const replacement of replacements) {
    replacement.apply();
  }
  patchedWindows.add(targetWindow);

  return {
    restore() {
      if (session.detached) {
        return;
      }
      session.detached = true;
      for (const replacement of replacements) {
        replacement.revert();
      }
      // Deleting from a `Map` while iterating it is safe; `detach` removes each entry.
      for (const trackedSocket of session.liveSockets.values()) {
        trackedSocket.detach();
      }
      session.liveSockets.clear();
      patchedWindows.delete(targetWindow);
    },
  };
}

type ReplaceValueArgs = {
  target: object;
  key: PropertyKey;
  value: unknown;
};

type Replacement = {
  apply: () => void;
  revert: () => void;
};

/**
 * Prepares to swap a data property's value while keeping its `writable`, `enumerable`
 * and `configurable` attributes, so the page can't tell from the descriptor.
 */
function replaceValue({ target, key, value }: ReplaceValueArgs): Replacement {
  const original = Object.getOwnPropertyDescriptor(target, key);
  if (!original || !('value' in original)) {
    throw new TypeError(`patchWebSocket: ${String(key)} is not a data property`);
  }
  return {
    apply() {
      Object.defineProperty(target, key, { ...original, value });
    },
    revert() {
      Object.defineProperty(target, key, original);
    },
  };
}
