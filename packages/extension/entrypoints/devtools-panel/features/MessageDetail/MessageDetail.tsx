import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@socket-inspector/shadcn/Tabs';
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

type PayloadTab = 'raw' | 'json';

type FormatJsonResult = { success: true; formattedJson: string } | { success: false };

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
  const [preferredTab, setPreferredTab] = useState<PayloadTab>('raw');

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
  const activeTab: PayloadTab = preferredTab === 'json' && formatResult.success ? 'json' : 'raw';
  const displayedPayload =
    activeTab === 'json' && formatResult.success
      ? formatResult.formattedJson
      : selectedMessage.payload;

  return (
    <Tabs
      value={activeTab}
      onValueChange={(value) => {
        if (value === 'json') {
          setPreferredTab('json');
        } else {
          setPreferredTab('raw');
        }
      }}
      className="flex h-full min-h-0 w-full flex-col gap-0"
    >
      <div className="flex shrink-0 items-center justify-between border-b px-2 py-1">
        <TabsList aria-label="Payload format" className="h-6 rounded-md p-0.5">
          <TabsTrigger value="raw" className="h-full rounded-sm px-2 py-0 text-xs">
            Raw
          </TabsTrigger>
          <TabsTrigger
            value="json"
            disabled={!formatResult.success}
            className="h-full rounded-sm px-2 py-0 text-xs"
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
      <TabsContent
        value="raw"
        className="focus-visible:ring-ring/50 min-h-0 w-full min-w-0 flex-1 focus-visible:ring-[3px] focus-visible:ring-inset"
      >
        <MessageDetailMonacoDisplay
          payload={selectedMessage.payload}
          language="plaintext"
          theme={theme}
        ></MessageDetailMonacoDisplay>
      </TabsContent>
      <TabsContent
        value="json"
        className="focus-visible:ring-ring/50 min-h-0 w-full min-w-0 flex-1 focus-visible:ring-[3px] focus-visible:ring-inset"
      >
        {formatResult.success && (
          <MessageDetailMonacoDisplay
            payload={formatResult.formattedJson}
            language="json"
            theme={theme}
          ></MessageDetailMonacoDisplay>
        )}
      </TabsContent>
    </Tabs>
  );
}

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
