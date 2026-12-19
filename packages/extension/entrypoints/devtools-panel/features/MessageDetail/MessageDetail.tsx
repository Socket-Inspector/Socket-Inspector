import type { SocketDetails, SocketMessage } from '@/utils/sharedTypes/sharedTypes';
import { MessageDetailEmptyView } from './MessageDetailEmptyView';
import { ScrollArea } from '@socket-inspector/shadcn/ScrollArea';
import { MessageDetailWebSocket } from './MessageDetailWebSocket';
import { copyToClipboard } from '@/utils/helpers';

export type MessageDetailProps = {
  socketStatus: SocketDetails['status'];
  hasMessages: boolean;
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
  socketStatus,
  hasMessages,
  selectedMessage,
  onCopyToComposer,
}: MessageDetailProps) {
  if (!hasMessages) {
    if (socketStatus === 'CLOSED') {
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

  const copyPayloadToClipboard = () => {
    void copyToClipboard(selectedMessage.payload);
  };

  return (
    <div className="h-full w-full">
      <ScrollArea className="h-full w-full">
        <MessageDetailWebSocket
          rawText={selectedMessage.payload}
          onCopyToClipboardClicked={copyPayloadToClipboard}
          onCopyToComposerClicked={() => {
            onCopyToComposer(selectedMessage);
          }}
        ></MessageDetailWebSocket>
      </ScrollArea>
    </div>
  );
}
