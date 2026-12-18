import type { ReducerAction, SocketState } from './stateTypes';

export function createInitialState(): SocketState {
  return {
    sockets: [],
    socketMessages: {},
  };
}

export function reducer(prevState: SocketState, action: ReducerAction): SocketState {
  if (action.type === 'SocketDetailsPacket') {
    const { socket } = action.payload;
    const existingSocket = prevState.sockets.some((s) => s.id === socket.id);
    if (existingSocket) {
      return {
        ...prevState,
        sockets: prevState.sockets.map((s) => (s.id === socket.id ? socket : s)),
      };
    } else {
      return { ...prevState, sockets: [...prevState.sockets, socket] };
    }
  } else if (action.type === 'SocketMessagePacket') {
    const { socket, message } = action.payload;

    const updatedSocketMessages = { ...prevState.socketMessages };
    const existingMessages = updatedSocketMessages[socket.id];
    if (existingMessages) {
      const isDuplicate = existingMessages.some((m) => m.id === message.id);
      if (isDuplicate) {
        return prevState;
      }
      updatedSocketMessages[socket.id] = [...existingMessages, message];
    } else {
      updatedSocketMessages[socket.id] = [message];
    }

    const customMessageOnSelectedSocket =
      message.endpoints.source === 'chrome_extension' &&
      prevState.selectedSocket &&
      prevState.selectedSocket.id === socket.id;

    if (customMessageOnSelectedSocket) {
      // trigger MessageTable scroll so that user can see the custom message
      return {
        ...prevState,
        socketMessages: updatedSocketMessages,
        selectedSocket: { ...prevState.selectedSocket!, unseenCustomMessageId: message.id },
      };
    }

    return { ...prevState, socketMessages: updatedSocketMessages };
  } else if (action.type === 'ClearDevtoolsStatePacket') {
    return createInitialState();
  } else if (action.type === 'SELECT_SOCKET') {
    return {
      ...prevState,
      selectedSocket: { id: action.payload.selectedSocketId },
    };
  } else if (action.type === 'SELECT_SOCKET_MESSAGE') {
    if (!prevState.selectedSocket) {
      throw new Error('Tried to call SELECT_SOCKET_MESSAGE when no socket is selected');
    }
    return {
      ...prevState,
      selectedSocket: {
        id: prevState.selectedSocket.id,
        selectedMessageId: action.payload.selectedMessageId,
      },
    };
  } else if (action.type === 'CLEAR_SELECTED_MESSAGE_ID') {
    if (!prevState.selectedSocket) {
      return prevState;
    }
    return {
      ...prevState,
      selectedSocket: {
        ...prevState.selectedSocket,
        selectedMessageId: undefined,
      },
    };
  } else if (action.type === 'CLEAR_SELECTED_SOCKET_MESSAGES') {
    const selectedSocketId = prevState.selectedSocket?.id;
    if (!selectedSocketId) {
      throw new Error('Tried to call CLEAR_SELECTED_SOCKET_MESSAGES when no socket is selected');
    }
    return {
      ...prevState,
      socketMessages: {
        ...prevState.socketMessages,
        [selectedSocketId]: [],
      },
      selectedSocket: prevState.selectedSocket
        ? { ...prevState.selectedSocket, selectedMessageId: undefined }
        : undefined,
    };
  } else if (action.type === 'PREFILL_MESSAGE_COMPOSER') {
    if (!prevState.selectedSocket) {
      throw new Error('Tried to call PREFILL_MESSAGE_COMPOSER when no socket is selected');
    }
    const { composerPrefill } = action.payload;
    return {
      ...prevState,
      selectedSocket: { ...prevState.selectedSocket, composerPrefill },
    };
  } else if (action.type === 'CLEAR_MESSAGE_COMPOSER_PREFILL') {
    if (!prevState.selectedSocket) {
      throw new Error('Tried to call CLEAR_MESSAGE_COMPOSER_PREFILL when no socket is selected');
    }
    return {
      ...prevState,
      selectedSocket: {
        ...prevState.selectedSocket,
        composerPrefill: undefined,
      },
    };
  } else if (action.type === 'CLEAR_UNSEEN_CUSTOM_MESSAGE_ID_ACTION') {
    if (!prevState.selectedSocket) {
      return prevState;
    }
    return {
      ...prevState,
      selectedSocket: {
        ...prevState.selectedSocket,
        unseenCustomMessageId: undefined,
      },
    };
  }
  return prevState;
}
