import { browser, defineBackground } from '#imports';
import { Relay } from '@/transport/relay';

export default defineBackground(() => {
  const connections = new Map<number, Relay>();

  const onPortsDisconnected = (tabId: number) => {
    connections.delete(tabId);
  };

  browser.runtime.onConnect.addListener((port) => {
    if (port.name.startsWith('DEVTOOLS_CHANNEL')) {
      const tabId = parseDevtoolsTabId(port.name);
      if (!connections.has(tabId)) {
        connections.set(tabId, new Relay({ tabId, onPortsDisconnected }));
      }
      connections.get(tabId)!.connectDevtoolsPort(port);
    } else if (port.name === 'CONTENT_SCRIPT_CHANNEL') {
      const tabId = import.meta.env.VITE_MOCK_TAB_ID
        ? parseInt(import.meta.env.VITE_MOCK_TAB_ID)
        : port.sender!.tab!.id!;
      if (!connections.has(tabId)) {
        connections.set(tabId, new Relay({ tabId, onPortsDisconnected }));
      }
      connections.get(tabId)!.connectContentPort(port);
    }
  });

  browser.runtime.onInstalled.addListener(async () => {
    try {
      await browser.runtime.setUninstallURL('https://forms.gle/Huv4At1j8gvbZnSh8');
    } catch {}
  });
});

function parseDevtoolsTabId(connectionName: string) {
  return Number(connectionName.split(':')[1]);
}
