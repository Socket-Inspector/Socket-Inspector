import { AppSidebar } from '@/components/AppSidebar/AppSidebar';
import { SidebarProvider } from '@socket-inspector/shadcn/Sidebar';
import { useSocketContext } from '@/hooks/useSocketState/useSocketState';
import { EmptySocketSelection } from '@/components/EmptySocketSelection';
import { MessageTable } from '@/components/MessageTable/MessageTable';
import { MessageComposer } from '@/components/MessageComposer/MessageComposer';
import { MessageDetail } from '@/components/MessageDetail/MessageDetail';
import { SocketStateProvider } from '@/hooks/useSocketState/useSocketState.tsx';
import { DevtoolsThemeProvider } from '@/hooks/useDevtoolsTheme.tsx';
import type { ServiceWorkerConnector } from '@/utils/serviceWorkerMessaging.ts';
import { PanelLayout } from './PanelLayout';

export type DevtoolsPanelAppProps = {
  serviceWorkerConnector: ServiceWorkerConnector;
};

export default function DevtoolsPanelApp({ serviceWorkerConnector }: DevtoolsPanelAppProps) {
  const sidebarStyle = {
    '--sidebar-width': '100%',
    '--sidebar-width-mobile': '100%',
  } as React.CSSProperties;

  return (
    <DevtoolsThemeProvider>
      <SocketStateProvider serviceWorkerConnector={serviceWorkerConnector}>
        <SidebarProvider style={sidebarStyle}>
          <AppPanels></AppPanels>
        </SidebarProvider>
      </SocketStateProvider>
    </DevtoolsThemeProvider>
  );
}

function AppPanels() {
  const { socketState } = useSocketContext();
  const isSocketSelected = Boolean(socketState.selectedSocket);
  return (
    <PanelLayout
      leftSidebar={<AppSidebar />}
      content={
        isSocketSelected
          ? {
              layout: 'three-pane',
              top: <MessageTable />,
              middle: <MessageDetail />,
              rightOrBottom: <MessageComposer />,
            }
          : {
              layout: 'single-pane',
              pane: <EmptySocketSelection hasSockets={socketState.sockets.length > 0} />,
            }
      }
    ></PanelLayout>
  );
}
