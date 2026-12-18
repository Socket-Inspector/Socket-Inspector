import type { ServiceWorkerConnector } from '@/utils/serviceWorkerMessaging.ts';
import { SidebarProvider } from '@socket-inspector/shadcn/Sidebar';
import { SocketStateProvider, useSocketState } from '../state/useSocketState.tsx';
import type { Theme } from './useDevtoolsTheme.ts';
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

  return (
    <SocketStateProvider serviceWorkerConnector={props.serviceWorkerConnector}>
      <SidebarProvider style={sidebarStyle}>
        <AppContent theme={theme} />
      </SidebarProvider>
    </SocketStateProvider>
  );
}

function AppContent(props: { theme: Theme }) {
  const { socketState } = useSocketState();
  const isSocketSelected = Boolean(socketState.selectedSocket);
  return (
    <AppLayout
      leftSidebar={<SocketSidebar />}
      content={
        isSocketSelected
          ? {
              layout: 'three-pane',
              top: <MessageTable />,
              middle: <MessageDetail />,
              rightOrBottom: <MessageComposer theme={props.theme} />,
            }
          : {
              layout: 'single-pane',
              pane: <EmptySocketSelection hasSockets={socketState.sockets.length > 0} />,
            }
      }
    ></AppLayout>
  );
}
