import ReactDOM from 'react-dom/client';
import { ServiceWorkerConnector } from '@/utils/serviceWorkerMessaging.ts';
import { browser } from '#imports';
import { loader } from '@monaco-editor/react';
import { monaco } from './monaco-small.ts';
import { App } from './app/App.tsx';

const tabId = import.meta.env.VITE_MOCK_TAB_ID
  ? parseInt(import.meta.env.VITE_MOCK_TAB_ID)
  : browser.devtools.inspectedWindow.tabId;

const serviceWorkerConnector = new ServiceWorkerConnector({
  channelName: `DEVTOOLS_CHANNEL:${tabId}`,
}).connect();

loader.config({ monaco });

void loader.init().then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <App serviceWorkerConnector={serviceWorkerConnector} />,
  );
});
