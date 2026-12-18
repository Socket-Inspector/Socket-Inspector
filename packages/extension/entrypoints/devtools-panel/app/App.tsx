import type { ServiceWorkerConnector } from '@/utils/serviceWorkerMessaging.ts';
import { SidebarProvider } from '@socket-inspector/shadcn/Sidebar';
import { SocketStateProvider, useSocketContext } from '../hooks/useSocketState/useSocketState.tsx';
import type { Theme } from './useDevtoolsTheme.ts';
import { useDevtoolsTheme } from './useDevtoolsTheme.ts';
import { AppSidebar } from '../features/AppSidebar/AppSidebar.tsx';
import { EmptySocketSelection } from './EmptySocketSelection.tsx';
import { MessageTable } from '../features/MessageTable/MessageTable.tsx';
import { MessageComposer } from '../features/MessageComposer/MessageComposer.tsx';
import { MessageDetail } from '../features/MessageDetail/MessageDetail.tsx';
import { AppLayout } from './AppLayout.tsx';

export type AppProps = {
  serviceWorkerConnector: ServiceWorkerConnector;
};

export function App({ serviceWorkerConnector }: AppProps) {
  const theme = useDevtoolsTheme();
  const sidebarStyle = {
    '--sidebar-width': '100%',
    '--sidebar-width-mobile': '100%',
  } as React.CSSProperties;

  return (
    <SocketStateProvider serviceWorkerConnector={serviceWorkerConnector}>
      <SidebarProvider style={sidebarStyle}>
        <AppContent theme={theme} />
      </SidebarProvider>
    </SocketStateProvider>
  );
}

type AppContentProps = {
  theme: Theme;
};

function AppContent({ theme }: AppContentProps) {
  const { socketState } = useSocketContext();
  const isSocketSelected = Boolean(socketState.selectedSocket);
  return (
    <AppLayout
      leftSidebar={<AppSidebar />}
      content={
        isSocketSelected
          ? {
              layout: 'three-pane',
              top: <MessageTable />,
              middle: <MessageDetail />,
              rightOrBottom: <MessageComposer theme={theme} />,
            }
          : {
              layout: 'single-pane',
              pane: <EmptySocketSelection hasSockets={socketState.sockets.length > 0} />,
            }
      }
    ></AppLayout>
  );
}
