import type { SocketMessage } from '@/domain/socket';
import { MessageDetailEmptyView } from './MessageDetailEmptyView';
import { ScrollArea } from '@socket-inspector/shadcn/ScrollArea';
import { MessageDetailActions } from './MessageDetailActions';
import { MessageDetailRawDisplay } from './MessageDetailRawDisplay';
import { copyToClipboard } from '@/utils/helpers';

export type MessageDetailProps = {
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
    <div className="h-full w-full">
      <ScrollArea className="h-full w-full">
        <div className="flex items-center justify-end px-2">
          <MessageDetailActions
            onCopyToClipboardClicked={() => {
              void copyToClipboard(selectedMessage.payload);
            }}
            onCopyToComposerClicked={() => {
              onCopyToComposer(selectedMessage);
            }}
          ></MessageDetailActions>
        </div>
        <MessageDetailRawDisplay rawText={selectedMessage.payload}></MessageDetailRawDisplay>
      </ScrollArea>
    </div>
  );
}
