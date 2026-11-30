import type { SocketLabel } from './types';

export type GetUnreadMessageErrorsArgs = {
  label: SocketLabel;
  messages: readonly unknown[];
};

/**
 * Every message a socket receives must be read by the test. An unread one usually means
 * something was delivered that shouldn't have been, such as a duplicate.
 */
export function getUnreadMessageErrors({ label, messages }: GetUnreadMessageErrorsArgs): Error[] {
  if (messages.length === 0) {
    return [];
  }
  return [new Error(`${label} received messages the test never read: ${JSON.stringify(messages)}`)];
}

export function throwIfAny(errors: Error[]): void {
  if (errors.length === 1) {
    throw errors[0];
  }
  if (errors.length > 1) {
    const details = errors.map((error, i) => `  ${i + 1}. ${error.message}`).join('\n');
    throw new AggregateError(errors, `${errors.length} unexpected harness errors:\n${details}`);
  }
}
