import type { SocketDetails, SocketMessage } from '@/utils/sharedTypes/sharedTypes';
import type { SocketIOConnection, SocketState } from './stateTypes';

export const querySelectedSocketDetails = (state: SocketState): SocketDetails | undefined => {
  if (!state.selectedSocket) {
    return undefined;
  }
  const selectedSocketId = state.selectedSocket.id;
  return state.sockets.find((s) => s.id === selectedSocketId);
};

export const querySelectedSocketMessages = (state: SocketState): Array<SocketMessage> => {
  if (!state.selectedSocket) {
    return [];
  }

  const selectedSocketId = state.selectedSocket.id;
  const selectedSocketDetails = querySelectedSocketDetails(state);

  if (!selectedSocketDetails) {
    return [];
  }

  return state.socketMessages[selectedSocketId] ?? [];
};

export const querySelectedMessage = (state: SocketState): SocketMessage | undefined => {
  const { selectedSocket } = state;
  if (!selectedSocket || !selectedSocket.selectedMessageId) {
    return undefined;
  }
  return querySelectedSocketMessages(state).find(
    (message) => message.id === selectedSocket.selectedMessageId,
  );
};

export type SocketIODetails =
  | { isSocketIOConnection: false }
  | { isSocketIOConnection: true; socketIOConnection: SocketIOConnection };

export const querySelectedSocketIODetails = (state: SocketState): SocketIODetails => {
  const { selectedSocket } = state;

  if (!selectedSocket) {
    return { isSocketIOConnection: false };
  }

  const socketIO = state.socketIOConnections[selectedSocket.id];

  if (!socketIO) {
    return { isSocketIOConnection: false };
  }

  return { isSocketIOConnection: true, socketIOConnection: socketIO };
};
