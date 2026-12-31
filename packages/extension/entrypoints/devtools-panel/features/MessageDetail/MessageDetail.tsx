import { useId, useState } from 'react';
import { Tabs, TabsList, TabsTrigger } from '@socket-inspector/shadcn/Tabs';
import type { SocketMessage } from '@/domain/socket';
import { copyToClipboard } from '@/utils/helpers';
import { MessageDetailActions } from './MessageDetailActions';
import { MessageDetailEmptyView } from './MessageDetailEmptyView';
import { MessageDetailMonacoDisplay } from './MessageDetailMonacoDisplay';

export type MessageDetailProps = {
  theme: 'light' | 'dark';
  isSocketClosed: boolean;
  socketHasMessages: boolean;
  selectedMessage?: SocketMessage;
  onCopyToComposer: (message: SocketMessage) => void;
};

export function MessageDetail(props: MessageDetailProps) {
  return (
    <aside className="h-full w-full" aria-labelledby="message-detail-heading">
      <h2 className="sr-only" id="message-detail-heading">
        Selected Message Details
      </h2>
      <MessageDetailContent {...props}></MessageDetailContent>
    </aside>
  );
}

function MessageDetailContent({
  theme,
  isSocketClosed,
  socketHasMessages,
  selectedMessage,
  onCopyToComposer,
}: MessageDetailProps) {
  const [preferredTab, setPreferredTab] = useState<'raw' | 'json'>('raw');
  const baseId = useId();

  if (!socketHasMessages) {
    if (isSocketClosed) {
      return <MessageDetailEmptyView headline="Connection closed"></MessageDetailEmptyView>;
    }
    return (
      <MessageDetailEmptyView
        headline="No messages captured"
        helperText="When the selected WebSocket sends or receives a message, it will show in the table above"
      ></MessageDetailEmptyView>
    );
  }

  if (!selectedMessage) {
    return (
      <MessageDetailEmptyView
        headline="Select a message"
        helperText="Click a row in the table to view full details"
      ></MessageDetailEmptyView>
    );
  }

  const formatResult = tryFormatJsonPayload(selectedMessage.payload);

  const activeTab = preferredTab === 'json' && formatResult.success ? 'json' : 'raw';

  const displayedPayload =
    activeTab === 'json' && formatResult.success
      ? formatResult.formattedJson
      : selectedMessage.payload;

  const rawTabId = `${baseId}-tab-raw`;
  const jsonTabId = `${baseId}-tab-json`;
  const tabPanelId = `${baseId}-tabpanel`;

  return (
    <Tabs
      className="flex h-full min-h-0 w-full flex-col gap-0"
      value={activeTab}
      onValueChange={(value) => {
        if (value === 'json') {
          setPreferredTab('json');
        } else {
          setPreferredTab('raw');
        }
      }}
    >
      <div className="flex shrink-0 items-center justify-between border-b px-2 py-1">
        <TabsList aria-label="Payload format" className="h-6 rounded-md p-0.5">
          <TabsTrigger
            className="h-full rounded-sm px-2 py-0 text-xs"
            id={rawTabId}
            aria-controls={tabPanelId}
            value="raw"
          >
            Raw
          </TabsTrigger>
          <TabsTrigger
            className="h-full rounded-sm px-2 py-0 text-xs"
            id={jsonTabId}
            aria-controls={tabPanelId}
            value="json"
            disabled={!formatResult.success}
          >
            JSON
          </TabsTrigger>
        </TabsList>
        <MessageDetailActions
          onCopyToClipboardClicked={() => {
            void copyToClipboard(displayedPayload);
          }}
          onCopyToComposerClicked={() => {
            onCopyToComposer({
              ...selectedMessage,
              payload: displayedPayload,
            });
          }}
        ></MessageDetailActions>
      </div>
      <div
        className="focus-visible:ring-ring/50 min-h-0 w-full min-w-0 flex-1 outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
        id={tabPanelId}
        role="tabpanel"
        aria-labelledby={activeTab === 'json' ? jsonTabId : rawTabId}
        tabIndex={0}
      >
        <MessageDetailMonacoDisplay
          payload={displayedPayload}
          language={activeTab === 'json' ? 'json' : 'plaintext'}
          theme={theme}
        ></MessageDetailMonacoDisplay>
      </div>
    </Tabs>
  );
}

type FormatJsonResult = { success: true; formattedJson: string } | { success: false };

function tryFormatJsonPayload(payload: string): FormatJsonResult {
  if (!payload.trim()) {
    return { success: false };
  }

  try {
    const parsed: unknown = JSON.parse(payload);
    return {
      success: true,
      formattedJson: JSON.stringify(parsed, null, 2),
    };
  } catch {
    return { success: false };
  }
}
