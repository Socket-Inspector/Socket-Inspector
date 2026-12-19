import type { Packet, SocketDetails, SocketMessage } from '@/utils/sharedTypes/sharedTypes';
import type { MessageComposerFormData } from '../features/MessageComposer/MessageComposer';

// #region State
export type SelectedSocketState = {
  id: SocketDetails['id'];
  selectedMessageId?: SocketMessage['id'];
  composerPrefill?: MessageComposerFormData;
  unseenCustomMessageId?: SocketMessage['id'];
};

export type PanelState = {
  sockets: Array<SocketDetails>;
  socketMessages: Record<SocketDetails['id'], Array<SocketMessage>>;
  selectedSocket?: SelectedSocketState;
};
// #endregion

// #region Actions
export type SelectSocketAction = {
  type: 'SELECT_SOCKET';
  payload: { socketId: SocketDetails['id'] };
};

export type SelectMessageAction = {
  type: 'SELECT_MESSAGE';
  payload: { messageId: SocketMessage['id'] | undefined };
};

export type ClearSelectedSocketMessagesAction = {
  type: 'CLEAR_SELECTED_SOCKET_MESSAGES';
};

export type PrefillMessageComposerAction = {
  type: 'PREFILL_MESSAGE_COMPOSER';
  payload: { composerPrefill: MessageComposerFormData };
};

export type ClearMessageComposerPrefillAction = {
  type: 'CLEAR_MESSAGE_COMPOSER_PREFILL';
};

export type ClearUnseenCustomMessageIdAction = {
  type: 'CLEAR_UNSEEN_CUSTOM_MESSAGE_ID';
};

export type PanelAction =
  | SelectSocketAction
  | SelectMessageAction
  | ClearSelectedSocketMessagesAction
  | PrefillMessageComposerAction
  | ClearMessageComposerPrefillAction
  | ClearUnseenCustomMessageIdAction
  | Packet;
// #endregion

// #region Reducer
export function createInitialState(): PanelState {
  return {
    sockets: [],
    socketMessages: {},
  };
}

export function panelReducer(prevState: PanelState, action: PanelAction): PanelState {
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
      selectedSocket: { id: action.payload.socketId },
    };
  } else if (action.type === 'SELECT_MESSAGE') {
    if (!prevState.selectedSocket) {
      if (action.payload.messageId === undefined) {
        return prevState;
      }
      throw new Error('Tried to call SELECT_MESSAGE when no socket is selected');
    }
    return {
      ...prevState,
      selectedSocket: {
        ...prevState.selectedSocket,
        selectedMessageId: action.payload.messageId,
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
  } else if (action.type === 'CLEAR_UNSEEN_CUSTOM_MESSAGE_ID') {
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
// #endregion

// #region Queries
export function querySelectedSocketDetails(state: PanelState): SocketDetails | undefined {
  if (!state.selectedSocket) {
    return undefined;
  }
  const selectedSocketId = state.selectedSocket.id;
  return state.sockets.find((s) => s.id === selectedSocketId);
}

export function querySelectedSocketMessages(state: PanelState): Array<SocketMessage> {
  if (!state.selectedSocket) {
    return [];
  }

  const selectedSocketId = state.selectedSocket.id;
  const selectedSocketDetails = querySelectedSocketDetails(state);

  if (!selectedSocketDetails) {
    return [];
  }

  return state.socketMessages[selectedSocketId] ?? [];
}

export function querySelectedMessage(state: PanelState): SocketMessage | undefined {
  const { selectedSocket } = state;
  if (!selectedSocket || !selectedSocket.selectedMessageId) {
    return undefined;
  }
  return querySelectedSocketMessages(state).find(
    (message) => message.id === selectedSocket.selectedMessageId,
  );
}
// #endregion
