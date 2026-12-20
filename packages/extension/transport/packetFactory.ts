import type { DebuggingPacket } from './packet';

export function createDebugPacket(message: string): DebuggingPacket {
  return {
    type: 'DebuggingPacket',
    payload: {
      message,
    },
  };
}
