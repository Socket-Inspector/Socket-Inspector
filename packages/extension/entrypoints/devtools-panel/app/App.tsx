import { useEffect, useReducer } from 'react';
import type { ServiceWorkerConnector } from '@/utils/serviceWorkerMessaging.ts';
import type { Packet } from '@/utils/sharedTypes/sharedTypes.ts';
import { SidebarProvider } from '@socket-inspector/shadcn/Sidebar';
import { createInitialState, reducer } from '../state/reducer.ts';
import { useDevtoolsTheme } from './useDevtoolsTheme.ts';
import { SocketSidebar } from '../features/SocketSidebar/SocketSidebar.tsx';
import { EmptySocketSelection } from './EmptySocketSelection.tsx';
import { MessageTable } from '../features/MessageTable/MessageTable.tsx';
import { MessageComposer } from '../features/MessageComposer/MessageComposer.tsx';
import { MessageDetail } from '../features/MessageDetail/MessageDetail.tsx';
import { AppLayout } from './AppLayout.tsx';

export function App(props: { serviceWorkerConnector: ServiceWorkerConnector }) {
  const [socketState, dispatch] = useReducer(reducer, createInitialState());
  const isSocketSelected = Boolean(socketState.selectedSocket);

  const sendPacket = (packet: Packet) => {
    props.serviceWorkerConnector.sendPacket(packet);
  };

  useEffect(() => {
    props.serviceWorkerConnector.subscribe((packet: Packet) => {
      dispatch(packet);
    });
  }, [props.serviceWorkerConnector]);

  const theme = useDevtoolsTheme();
  
  const sidebarStyle = {
    '--sidebar-width': '100%',
    '--sidebar-width-mobile': '100%',
  } as React.CSSProperties;

  return (
    <SidebarProvider style={sidebarStyle}>
      <AppLayout
        leftSidebar={
          <SocketSidebar socketState={socketState} dispatch={dispatch} sendPacket={sendPacket} />
        }
        content={
          isSocketSelected
            ? {
                layout: 'three-pane',
                top: (
                  <MessageTable
                    socketState={socketState}
                    dispatch={dispatch}
                    sendPacket={sendPacket}
                  />
                ),
                middle: <MessageDetail socketState={socketState} dispatch={dispatch} />,
                rightOrBottom: (
                  <MessageComposer
                    theme={theme}
                    socketState={socketState}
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
