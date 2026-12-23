import { useEffect, useRef } from 'react';
import { useImmer } from 'use-immer';
import type { ServiceWorkerConnector } from '@/transport/serviceWorkerConnector';
import type { CloseConnectionPacket, Packet } from '@/transport/packet';
import type { SocketDetails, SocketMessage } from '@/domain/socket';
import { SidebarProvider } from '@socket-inspector/shadcn/Sidebar';
import { useTheme } from './useTheme';
import { SocketSidebar } from '../features/SocketSidebar/SocketSidebar';
import { EmptySocketSelection } from '../layout/EmptySocketSelection';
import { MessageTable } from '../features/MessageTable/MessageTable';
import {
  MessageComposer,
  type MessageComposerHandle,
} from '../features/MessageComposer/MessageComposer';
import { MessageDetail } from '../features/MessageDetail/MessageDetail';
import {
  AppLayout,
  MiddlePane,
  RightOrBottomPane,
  SinglePaneLayout,
  ThreePaneLayout,
  TopPane,
} from '../layout/AppLayout';

export type AppProps = {
  serviceWorkerConnector: ServiceWorkerConnector;
};

type SocketMessages = Record<SocketDetails['id'], Array<SocketMessage>>;

type SelectedSocketState = {
  id: SocketDetails['id'];
  selectedMessageId?: SocketMessage['id'];
  unseenCustomMessageId?: SocketMessage['id'];
};

export function App({ serviceWorkerConnector }: AppProps) {
  const theme = useTheme();

  const [sockets, updateSockets] = useImmer<Array<SocketDetails>>([]);
  const [socketMessages, updateSocketMessages] = useImmer<SocketMessages>({});
  const [selectedSocket, updateSelectedSocket] = useImmer<SelectedSocketState | undefined>(
    undefined,
  );

  const selectedSocketDetails: SocketDetails | undefined = selectedSocket
    ? sockets.find((s) => s.id === selectedSocket.id)
    : undefined;

  const selectedSocketMessages: Array<SocketMessage> = selectedSocket
    ? (socketMessages[selectedSocket.id] ?? [])
    : [];

  const selectedMessage: SocketMessage | undefined = selectedSocket?.selectedMessageId
    ? selectedSocketMessages.find((m) => m.id === selectedSocket.selectedMessageId)
    : undefined;

  useEffect(() => {
    serviceWorkerConnector.subscribe((packet: Packet) => {
      if (packet.type === 'SocketDetailsPacket') {
        const { socket } = packet.payload;
        updateSockets((draft) => {
          const index = draft.findIndex((s) => s.id === socket.id);
          if (index !== -1) {
            draft[index] = socket;
          } else {
            draft.push(socket);
          }
        });
      } else if (packet.type === 'SocketMessagePacket') {
        const { socket, message } = packet.payload;

        updateSocketMessages((draft) => {
          const existingMessages = draft[socket.id];
          if (existingMessages) {
            if (!existingMessages.some((m) => m.id === message.id)) {
              existingMessages.push(message);
            }
          } else {
            draft[socket.id] = [message];
          }
        });

        if (message.endpoints.source === 'chrome_extension') {
          // trigger MessageTable scroll so that user can see the custom message
          updateSelectedSocket((draft) => {
            if (draft?.id === socket.id) {
              draft.unseenCustomMessageId = message.id;
            }
          });
        }
      } else if (packet.type === 'ClearDevtoolsStatePacket') {
        updateSockets([]);
        updateSocketMessages({});
        updateSelectedSocket(undefined);
      }
    });
  }, [serviceWorkerConnector, updateSelectedSocket, updateSocketMessages, updateSockets]);

  const composerRef = useRef<MessageComposerHandle>(null);
  const copyMessageToComposer = (message: SocketMessage) => {
    composerRef.current?.setValue({
      destination: message.endpoints.destination,
      payload: message.payload,
    });
  };

  const clearSelectedMessage = () => {
    updateSelectedSocket((draft) => {
      if (draft && draft.selectedMessageId !== undefined) {
        draft.selectedMessageId = undefined;
      }
    });
  };

  return (
    <SidebarProvider style={{ '--sidebar-width': '100%' } as React.CSSProperties}>
      <AppLayout
        leftSidebar={
          <SocketSidebar
            sockets={sockets}
            selectedSocketId={selectedSocket?.id}
            onSelectSocket={(socketId) => {
              if (socketId !== selectedSocket?.id) {
                composerRef.current?.clearError();
              }
              updateSelectedSocket({ id: socketId });
            }}
            onCloseSocket={({ socketId, code, reason }) => {
              const packet: CloseConnectionPacket = {
                type: 'CloseConnectionPacket',
                payload: { socketId, code },
              };
              if (reason) {
                packet.payload.reason = reason;
              }
              serviceWorkerConnector.sendPacket(packet);
            }}
          ></SocketSidebar>
        }
      >
        {selectedSocket && selectedSocketDetails ? (
          <ThreePaneLayout>
            <TopPane>
              <MessageTable
                socket={selectedSocketDetails}
                messages={selectedSocketMessages}
                selectedMessageId={selectedSocket.selectedMessageId}
                unseenCustomMessageId={selectedSocket.unseenCustomMessageId}
                onSelectMessage={(messageId) => {
                  updateSelectedSocket((draft) => {
                    if (draft) {
                      draft.selectedMessageId = messageId;
                    }
                  });
                }}
                onFilterChange={clearSelectedMessage}
                onSearchChange={clearSelectedMessage}
                onClearMessages={() => {
                  updateSocketMessages((draft) => {
                    draft[selectedSocket.id] = [];
                  });
                  clearSelectedMessage();
                }}
                onTogglePause={() => {
                  serviceWorkerConnector.sendPacket({
                    type: selectedSocketDetails.isPaused
                      ? 'ResumeSocketPacket'
                      : 'PauseSocketPacket',
                    payload: { socketId: selectedSocketDetails.id },
                  });
                }}
                onCopyToComposer={copyMessageToComposer}
                onCustomMessageSeen={() => {
                  updateSelectedSocket((draft) => {
                    if (draft) {
                      draft.unseenCustomMessageId = undefined;
                    }
                  });
                }}
              ></MessageTable>
            </TopPane>
            <MiddlePane>
              <MessageDetail
                isSocketClosed={selectedSocketDetails.status === 'CLOSED'}
                socketHasMessages={selectedSocketMessages.length > 0}
                selectedMessage={selectedMessage}
                onCopyToComposer={copyMessageToComposer}
              ></MessageDetail>
            </MiddlePane>
            <RightOrBottomPane>
              <MessageComposer
                ref={composerRef}
                theme={theme}
                socketStatus={selectedSocketDetails.status}
                onSubmit={({ destination, payload }) => {
                  serviceWorkerConnector.sendPacket({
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
              ></MessageComposer>
            </RightOrBottomPane>
          </ThreePaneLayout>
        ) : (
          <SinglePaneLayout>
            <EmptySocketSelection hasSockets={sockets.length > 0}></EmptySocketSelection>
          </SinglePaneLayout>
        )}
      </AppLayout>
    </SidebarProvider>
  );
}
