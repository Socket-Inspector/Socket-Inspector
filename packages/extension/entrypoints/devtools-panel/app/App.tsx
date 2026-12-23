import { useEffect, useRef, useState } from 'react';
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
import { AppLayout } from '../layout/AppLayout';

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

  const [sockets, setSockets] = useState<Array<SocketDetails>>([]);
  const [socketMessages, setSocketMessages] = useState<SocketMessages>({});
  const [selectedSocket, setSelectedSocket] = useState<SelectedSocketState | undefined>(undefined);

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
        setSockets((prev) => {
          const exists = prev.some((s) => s.id === socket.id);
          if (exists) {
            return prev.map((s) => (s.id === socket.id ? socket : s));
          }
          return [...prev, socket];
        });
      } else if (packet.type === 'SocketMessagePacket') {
        const { socket, message } = packet.payload;

        setSocketMessages((prev) => {
          const existingMessages = prev[socket.id];
          if (existingMessages) {
            if (existingMessages.some((m) => m.id === message.id)) {
              return prev;
            }
            return { ...prev, [socket.id]: [...existingMessages, message] };
          }
          return { ...prev, [socket.id]: [message] };
        });

        if (message.endpoints.source === 'chrome_extension') {
          // trigger MessageTable scroll so that user can see the custom message
          setSelectedSocket((prev) =>
            prev?.id === socket.id ? { ...prev, unseenCustomMessageId: message.id } : prev,
          );
        }
      } else if (packet.type === 'ClearDevtoolsStatePacket') {
        setSockets([]);
        setSocketMessages({});
        setSelectedSocket(undefined);
      }
    });
  }, [serviceWorkerConnector]);

  const composerRef = useRef<MessageComposerHandle>(null);
  const copyMessageToComposer = (message: SocketMessage) => {
    composerRef.current?.setValue({
      destination: message.endpoints.destination,
      payload: message.payload,
    });
  };

  const clearSelectedMessage = () => {
    setSelectedSocket((prev) => {
      if (!prev || prev.selectedMessageId === undefined) {
        return prev;
      }
      return { ...prev, selectedMessageId: undefined };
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
              setSelectedSocket({ id: socketId });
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
                      setSelectedSocket((prev) =>
                        prev ? { ...prev, selectedMessageId: messageId } : prev,
                      );
                    }}
                    onFilterChange={clearSelectedMessage}
                    onSearchChange={clearSelectedMessage}
                    onClearMessages={() => {
                      setSocketMessages((prev) => ({
                        ...prev,
                        [selectedSocket.id]: [],
                      }));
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
                      setSelectedSocket((prev) =>
                        prev ? { ...prev, unseenCustomMessageId: undefined } : prev,
                      );
                    }}
                  ></MessageTable>
                ),
                middle: (
                  <MessageDetail
                    isSocketClosed={selectedSocketDetails.status === 'CLOSED'}
                    socketHasMessages={selectedSocketMessages.length > 0}
                    selectedMessage={selectedMessage}
                    onCopyToComposer={copyMessageToComposer}
                  ></MessageDetail>
                ),
                rightOrBottom: (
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
                ),
              }
            : {
                layout: 'single-pane',
                pane: <EmptySocketSelection hasSockets={sockets.length > 0}></EmptySocketSelection>,
              }
        }
      ></AppLayout>
    </SidebarProvider>
  );
}
