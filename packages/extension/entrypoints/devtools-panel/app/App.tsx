import { useEffect, useReducer } from 'react';
import type { ServiceWorkerConnector } from '@/utils/serviceWorkerMessaging.ts';
import type { Packet, SocketDetails, SocketMessage } from '@/utils/sharedTypes/sharedTypes.ts';
import { SidebarProvider } from '@socket-inspector/shadcn/Sidebar';
import { createInitialState, reducer } from '../state/reducer.ts';
import type { SocketState } from '../state/stateTypes.ts';
import { useDevtoolsTheme } from './useDevtoolsTheme.ts';
import { SocketSidebar } from '../features/SocketSidebar/SocketSidebar.tsx';
import { EmptySocketSelection } from './EmptySocketSelection.tsx';
import { MessageTable } from '../features/MessageTable/MessageTable.tsx';
import { MessageComposer } from '../features/MessageComposer/MessageComposer.tsx';
import { MessageDetail } from '../features/MessageDetail/MessageDetail.tsx';
import { AppLayout } from './AppLayout.tsx';

export function App(props: { serviceWorkerConnector: ServiceWorkerConnector }) {
  const theme = useDevtoolsTheme();

  const sidebarStyle = {
    '--sidebar-width': '100%',
    '--sidebar-width-mobile': '100%',
  } as React.CSSProperties;

  const [socketState, dispatch] = useReducer(reducer, createInitialState());

  useEffect(() => {
    props.serviceWorkerConnector.subscribe((packet: Packet) => {
      dispatch(packet);
    });
  }, [props.serviceWorkerConnector]);

  const sendPacket = (packet: Packet) => {
    props.serviceWorkerConnector.sendPacket(packet);
  };

  const selectedSocket = socketState.selectedSocket;
  const selectedSocketDetails = querySelectedSocketDetails(socketState);
  const selectedSocketMessages = querySelectedSocketMessages(socketState);
  const selectedMessage = querySelectedMessage(socketState);

  return (
    <SidebarProvider style={sidebarStyle}>
      <AppLayout
        leftSidebar={
          <SocketSidebar
            sockets={socketState.sockets}
            selectedSocketId={selectedSocket?.id}
            dispatch={dispatch}
            sendPacket={sendPacket}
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
                    dispatch={dispatch}
                    sendPacket={sendPacket}
                  />
                ),
                middle: (
                  <MessageDetail
                    socketStatus={selectedSocketDetails.status}
                    hasMessages={selectedSocketMessages.length > 0}
                    selectedMessage={selectedMessage}
                    dispatch={dispatch}
                  />
                ),
                rightOrBottom: (
                  <MessageComposer
                    theme={theme}
                    socketId={selectedSocketDetails.id}
                    socketStatus={selectedSocketDetails.status}
                    composerPrefill={selectedSocket.composerPrefill}
                    dispatch={dispatch}
                    sendPacket={sendPacket}
                  />
                ),
              }
            : {
                layout: 'single-pane',
                pane: <EmptySocketSelection hasSockets={socketState.sockets.length > 0} />,
              }
        }
      ></AppLayout>
    </SidebarProvider>
  );
}

function querySelectedSocketDetails(state: SocketState): SocketDetails | undefined {
  if (!state.selectedSocket) {
    return undefined;
  }
  const selectedSocketId = state.selectedSocket.id;
  return state.sockets.find((s) => s.id === selectedSocketId);
}

function querySelectedSocketMessages(state: SocketState): Array<SocketMessage> {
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

function querySelectedMessage(state: SocketState): SocketMessage | undefined {
  const { selectedSocket } = state;
  if (!selectedSocket || !selectedSocket.selectedMessageId) {
    return undefined;
  }
  return querySelectedSocketMessages(state).find(
    (message) => message.id === selectedSocket.selectedMessageId,
  );
}
