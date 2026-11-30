import type * as InterceptorModule from '../..';
import type { MessageDecision } from '../..';
import type { ConsumerEvent, HarnessConsumer, HarnessWindow } from './pageTypes';

/**
 * Runs in the page right after the interceptor bundle, at document start (see
 * `createPatchScript`, which passes in the bundle's exports). Patches the page's
 * `WebSocket` with a consumer that watches everything and reports it to Node, the way
 * the extension does when idle. It blocks only the sockets Node asks it to, and runs
 * any hooks a test sets.
 *
 * Serialized as source text, so it must be self-contained.
 */
export function installHarnessConsumer(interceptor: typeof InterceptorModule): void {
  const harnessWindow = window as unknown as HarnessWindow;
  harnessWindow.__interceptor = interceptor;
  const timeline = (harnessWindow.__harnessTimeline ??= []);
  const report = (event: ConsumerEvent) => {
    harnessWindow.__harnessConsumerEmit(event).catch(() => {});
  };

  const consumer: HarnessConsumer = {
    sockets: [],
    blocking: new Set(),
    hooks: {},
    decide: (id) => (consumer.blocking.has(id) ? 'block' : 'pass'),
  };
  harnessWindow.__harnessConsumer = consumer;

  harnessWindow.__harnessPatch = interceptor.patchWebSocket(window, {
    onSocket(socket) {
      const id = consumer.sockets.push(socket) - 1;
      timeline.push('interceptor:onSocket');
      report({ type: 'socket', id, url: socket.url, readyState: socket.readyState });
      consumer.hooks.onSocket?.(socket);
      return {
        onOpen() {
          timeline.push('interceptor:onOpen');
          report({ type: 'open', id });
          consumer.hooks.onOpen?.(socket);
        },
        onMessage(message) {
          timeline.push('interceptor:onMessage');
          report({ type: 'message', id, message });
          const hooked = consumer.hooks.onMessage?.(socket, message);
          // Not `??`: a hook's `null` must reach the interceptor as is.
          return (hooked !== undefined ? hooked : consumer.decide(id)) as MessageDecision;
        },
        onClose(details) {
          timeline.push('interceptor:onClose');
          report({ type: 'close', id, details });
          consumer.hooks.onClose?.(socket, details);
        },
      };
    },
    onError(error) {
      report({ type: 'error', message: error instanceof Error ? error.message : String(error) });
      consumer.hooks.onError?.(error);
    },
  });
}
