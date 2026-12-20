import { useEffect, useReducer, useRef } from 'react';
import type { ServiceWorkerConnector } from '@/utils/serviceWorkerMessaging.ts';
import type {
  CloseConnectionPacket,
  Packet,
  SocketMessage,
} from '@/utils/sharedTypes/sharedTypes.ts';
import { SidebarProvider } from '@socket-inspector/shadcn/Sidebar';
import { useTheme } from './useTheme.ts';
import {
  createInitialState,
  panelReducer,
  querySelectedMessage,
  querySelectedSocketDetails,
  querySelectedSocketMessages,
} from './panelReducer.ts';
import { SocketSidebar } from '../features/SocketSidebar/SocketSidebar.tsx';
import { EmptySocketSelection } from '../layout/EmptySocketSelection.tsx';
import { MessageTable } from '../features/MessageTable/MessageTable.tsx';
import {
  MessageComposer,
  type MessageComposerHandle,
} from '../features/MessageComposer/MessageComposer.tsx';
import { MessageDetail } from '../features/MessageDetail/MessageDetail.tsx';
import { AppLayout } from '../layout/AppLayout.tsx';

export function App(props: { serviceWorkerConnector: ServiceWorkerConnector }) {
  const theme = useTheme();
  const [state, dispatch] = useReducer(panelReducer, undefined, createInitialState);
  const composerRef = useRef<MessageComposerHandle>(null);

  useEffect(() => {
    props.serviceWorkerConnector.subscribe((packet: Packet) => {
      dispatch(packet);
    });
  }, [props.serviceWorkerConnector]);

  const selectedSocket = state.selectedSocket;
  const selectedSocketDetails = querySelectedSocketDetails(state);
  const selectedSocketMessages = querySelectedSocketMessages(state);
  const selectedMessage = querySelectedMessage(state);

  const copyMessageToComposer = (message: SocketMessage) => {
    composerRef.current?.setValue({
      destination: message.endpoints.destination,
      payload: message.payload,
    });
  };

  return (
    <SidebarProvider style={{ '--sidebar-width': '100%' } as React.CSSProperties}>
      <AppLayout
        leftSidebar={
          <SocketSidebar
            sockets={state.sockets}
            selectedSocketId={selectedSocket?.id}
            onSelectSocket={(socketId) => {
              if (socketId !== selectedSocket?.id) {
                composerRef.current?.clearError();
              }
              dispatch({ type: 'SELECT_SOCKET', payload: { socketId } });
            }}
            onCloseSocket={({ socketId, code, reason }) => {
              const packet: CloseConnectionPacket = {
                type: 'CloseConnectionPacket',
                payload: { socketId, code },
              };
              if (reason) {
                packet.payload.reason = reason;
              }
              props.serviceWorkerConnector.sendPacket(packet);
            }}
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
                    onSelectMessage={(messageId) => {
                      dispatch({ type: 'SELECT_MESSAGE', payload: { messageId } });
                    }}
                    onFilterChange={() => {
                      dispatch({ type: 'SELECT_MESSAGE', payload: { messageId: undefined } });
                    }}
                    onSearchChange={() => {
                      dispatch({ type: 'SELECT_MESSAGE', payload: { messageId: undefined } });
                    }}
                    onClearMessages={() => {
                      dispatch({ type: 'CLEAR_SELECTED_SOCKET_MESSAGES' });
                    }}
                    onTogglePause={() => {
                      props.serviceWorkerConnector.sendPacket({
                        type: selectedSocketDetails.isPaused
                          ? 'ResumeSocketPacket'
                          : 'PauseSocketPacket',
                        payload: { socketId: selectedSocketDetails.id },
                      });
                    }}
                    onCopyToComposer={copyMessageToComposer}
                    onCustomMessageSeen={() => {
                      dispatch({ type: 'CLEAR_UNSEEN_CUSTOM_MESSAGE_ID' });
                    }}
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
                    ref={composerRef}
                    theme={theme}
                    socketStatus={selectedSocketDetails.status}
                    onSubmit={({ destination, payload }) => {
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
                    }}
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
