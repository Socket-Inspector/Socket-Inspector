import type { PatchOptions } from './types';

export type CallbackGuard = {
  /**
   * Runs consumer code. If it throws, the error goes to the consumer's `onError` and
   * `undefined` is returned. Nothing is ever re-thrown into page code or logged to the
   * page console.
   */
  run: <T>(callback: () => T) => T | undefined;
};

export function createCallbackGuard(onError: PatchOptions['onError']): CallbackGuard {
  const report = (error: unknown) => {
    if (typeof onError !== 'function') {
      return;
    }
    try {
      onError(error);
    } catch {
      // `onError` itself threw. There's nowhere left to report it without touching the page.
    }
  };

  return {
    run(callback) {
      try {
        return callback();
      } catch (error) {
        report(error);
        return undefined;
      }
    },
  };
}
