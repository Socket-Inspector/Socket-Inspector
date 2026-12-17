import ReactDOM from 'react-dom/client';
import { ServiceWorkerConnector } from '@/utils/serviceWorkerMessaging.ts';
import { browser } from '#imports';
import { loader } from '@monaco-editor/react';
import { monaco } from './monaco-small.ts';
import { AppSidebar } from './components/AppSidebar/AppSidebar';
import { SidebarProvider } from '@socket-inspector/shadcn/Sidebar';
import { SocketStateProvider, useSocketContext } from './hooks/useSocketState/useSocketState.tsx';
import { EmptySocketSelection } from './components/EmptySocketSelection';
import { MessageTable } from './components/MessageTable/MessageTable';
import { MessageComposer } from './components/MessageComposer/MessageComposer';
import { MessageDetail } from './components/MessageDetail/MessageDetail';
import { DevtoolsThemeProvider } from './hooks/useDevtoolsTheme.tsx';
import { PanelLayout } from './components/PanelLayout';

const tabId = import.meta.env.VITE_MOCK_TAB_ID
  ? parseInt(import.meta.env.VITE_MOCK_TAB_ID)
  : browser.devtools.inspectedWindow.tabId;

const serviceWorkerConnector = new ServiceWorkerConnector({
  channelName: `DEVTOOLS_CHANNEL:${tabId}`,
}).connect();

loader.config({ monaco });

void loader.init().then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(<DevtoolsPanelApp />);
});

function DevtoolsPanelApp() {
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
