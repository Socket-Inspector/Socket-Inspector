import ReactDOM from 'react-dom/client';
import DevtoolsPanelApp from './DevtoolsPanelApp.tsx';
import { ServiceWorkerConnector } from '@/utils/serviceWorkerMessaging.ts';
import { browser } from '#imports';

/**
 * @see monaco: https://github.com/microsoft/monaco-editor
 * @see monaco-react: https://github.com/suren-atoyan/monaco-react
 */
import { loader } from '@monaco-editor/react';
import { monaco } from './monaco-small.ts';

const tabId = import.meta.env.VITE_MOCK_TAB_ID
  ? parseInt(import.meta.env.VITE_MOCK_TAB_ID)
  : browser.devtools.inspectedWindow.tabId;

const serviceWorkerConnector = new ServiceWorkerConnector({
  channelName: `DEVTOOLS_CHANNEL:${tabId}`,
}).connect();

loader.config({ monaco });

void loader.init().then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <DevtoolsPanelApp serviceWorkerConnector={serviceWorkerConnector}></DevtoolsPanelApp>,
  );
});
