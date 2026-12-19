import type { SocketDetails, SocketMessage } from '@/utils/sharedTypes/sharedTypes';
import type { SocketState } from '../state/stateTypes';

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
