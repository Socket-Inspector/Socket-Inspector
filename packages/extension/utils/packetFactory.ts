import type { DebuggingPacket } from '@/transport/packet';

export function createDebugPacket(message: string): DebuggingPacket {
  return {
    type: 'DebuggingPacket',
    payload: {
      message,
    },
  };
}
