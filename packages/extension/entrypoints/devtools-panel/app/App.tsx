import { useEffect, useReducer } from 'react';
import type { ServiceWorkerConnector } from '@/utils/serviceWorkerMessaging.ts';
import type {
  CloseConnectionPacket,
  Packet,
  SocketDetails,
  SocketMessage,
} from '@/utils/sharedTypes/sharedTypes.ts';
import { processJsonPayload } from '@/utils/payloadProcessors';
import { SidebarProvider } from '@socket-inspector/shadcn/Sidebar';
import { useTheme } from './useTheme.ts';
import {
  createInitialState,
  panelReducer,
  querySelectedMessage,
  querySelectedSocketDetails,
  querySelectedSocketMessages,
} from './panelReducer.ts';
import {
  SocketSidebar,
  type CloseSocketRequest,
} from '../features/SocketSidebar/SocketSidebar.tsx';
import { EmptySocketSelection } from '../layout/EmptySocketSelection.tsx';
import { MessageTable } from '../features/MessageTable/MessageTable.tsx';
import {
  MessageComposer,
  type MessageComposerSubmitData,
} from '../features/MessageComposer/MessageComposer.tsx';
import { MessageDetail } from '../features/MessageDetail/MessageDetail.tsx';
import { AppLayout } from '../layout/AppLayout.tsx';

export function App(props: { serviceWorkerConnector: ServiceWorkerConnector }) {
  const theme = useTheme();
  const [state, dispatch] = useReducer(panelReducer, undefined, createInitialState);

  useEffect(() => {
    props.serviceWorkerConnector.subscribe((packet: Packet) => {
      dispatch(packet);
    });
  }, [props.serviceWorkerConnector]);

  const selectedSocket = state.selectedSocket;
  const selectedSocketDetails = querySelectedSocketDetails(state);
  const selectedSocketMessages = querySelectedSocketMessages(state);
  const selectedMessage = querySelectedMessage(state);

  const selectSocket = (socketId: SocketDetails['id']) => {
    dispatch({
      type: 'SELECT_SOCKET',
      payload: { socketId },
    });
  };

  const closeSocket = ({ socketId, code, reason }: CloseSocketRequest) => {
    const packet: CloseConnectionPacket = {
      type: 'CloseConnectionPacket',
      payload: {
        socketId,
        code,
      },
    };
    if (reason) {
      packet.payload.reason = reason;
    }
    props.serviceWorkerConnector.sendPacket(packet);
  };

  const selectMessage = (messageId: SocketMessage['id'] | undefined) => {
    dispatch({
      type: 'SELECT_MESSAGE',
      payload: { messageId },
    });
  };

  const clearMessages = () => {
    dispatch({ type: 'CLEAR_SELECTED_SOCKET_MESSAGES' });
  };

  const togglePauseSocket = () => {
    if (!selectedSocketDetails) {
      return;
    }
    if (selectedSocketDetails.isPaused) {
      props.serviceWorkerConnector.sendPacket({
        type: 'ResumeSocketPacket',
        payload: { socketId: selectedSocketDetails.id },
      });
    } else {
      props.serviceWorkerConnector.sendPacket({
        type: 'PauseSocketPacket',
        payload: { socketId: selectedSocketDetails.id },
      });
    }
  };

  const copyMessageToComposer = (message: SocketMessage) => {
    const validJSON = processJsonPayload(message.payload).success;
    dispatch({
      type: 'PREFILL_MESSAGE_COMPOSER',
      payload: {
        composerPrefill: {
          destination: message.endpoints.destination,
          payloadType: validJSON ? 'json' : 'raw',
          payload: message.payload,
        },
      },
    });
  };

  const consumeComposerPrefill = () => {
    dispatch({ type: 'CLEAR_MESSAGE_COMPOSER_PREFILL' });
  };

  const markCustomMessageSeen = () => {
    dispatch({ type: 'CLEAR_UNSEEN_CUSTOM_MESSAGE_ID' });
  };

  const sendCustomMessage = ({ destination, payload }: MessageComposerSubmitData) => {
    if (!selectedSocketDetails) {
      return;
    }
    props.serviceWorkerConnector.sendPacket({
      type: 'UserInjectedSocketMessagePacket',
      payload: {
        message: {
          socketId: selectedSocketDetails.id,
          destination,
          payload,
        },
      },
    });
  };

  return (
    <SidebarProvider style={{ '--sidebar-width': '100%' } as React.CSSProperties}>
      <AppLayout
        leftSidebar={
          <SocketSidebar
            sockets={state.sockets}
            selectedSocketId={selectedSocket?.id}
            onSelectSocket={selectSocket}
            onCloseSocket={closeSocket}
          />
        }
        content={
          selectedSocket && selectedSocketDetails
            ? {
                layout: 'three-pane',
                top: (
                  <MessageTable
                    socket={selectedSocketDetails}
                    messages={selectedSocketMessages}
                    selectedMessageId={selectedSocket.selectedMessageId}
                    unseenCustomMessageId={selectedSocket.unseenCustomMessageId}
                    onSelectMessage={selectMessage}
                    onClearMessages={clearMessages}
                    onTogglePause={togglePauseSocket}
                    onCopyToComposer={copyMessageToComposer}
                    onCustomMessageSeen={markCustomMessageSeen}
                  />
                ),
                middle: (
                  <MessageDetail
                    socketStatus={selectedSocketDetails.status}
                    hasMessages={selectedSocketMessages.length > 0}
                    selectedMessage={selectedMessage}
                    onCopyToComposer={copyMessageToComposer}
                  />
                ),
                rightOrBottom: (
                  <MessageComposer
                    theme={theme}
                    socketId={selectedSocketDetails.id}
                    socketStatus={selectedSocketDetails.status}
                    composerPrefill={selectedSocket.composerPrefill}
                    onSendMessage={sendCustomMessage}
                    onPrefillApplied={consumeComposerPrefill}
                  />
                ),
              }
            : {
                layout: 'single-pane',
                pane: <EmptySocketSelection hasSockets={state.sockets.length > 0} />,
              }
        }
      ></AppLayout>
    </SidebarProvider>
  );
}
