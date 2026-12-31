import type { SocketMessage } from '@/domain/socket';
import { MessageDetailEmptyView } from './MessageDetailEmptyView';
import { MessageDetailActions } from './MessageDetailActions';
import { MessageDetailMonacoDisplay } from './MessageDetailMonacoDisplay';
import { copyToClipboard } from '@/utils/helpers';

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

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <div className="flex shrink-0 items-center justify-end px-2">
        <MessageDetailActions
          onCopyToClipboardClicked={() => {
            void copyToClipboard(selectedMessage.payload);
          }}
          onCopyToComposerClicked={() => {
            onCopyToComposer(selectedMessage);
          }}
        ></MessageDetailActions>
      </div>
      <div className="min-h-0 w-full min-w-0 flex-1">
        <MessageDetailMonacoDisplay
          payload={selectedMessage.payload}
          theme={theme}
        ></MessageDetailMonacoDisplay>
      </div>
    </div>
  );
}
