import type { SocketDetails, SocketMessage } from '@/utils/sharedTypes/sharedTypes';
import type { SocketDispatch } from '../../state/stateTypes';
import { MessageDetailEmptyView } from './MessageDetailEmptyView';
import { ScrollArea } from '@socket-inspector/shadcn/ScrollArea';
import { MessageDetailWebSocket } from './MessageDetailWebSocket';
import { copyToClipboard } from '@/utils/helpers';
import { processJsonPayload } from '@/utils/payloadProcessors';

export type MessageDetailProps = {
  socketStatus: SocketDetails['status'];
  hasMessages: boolean;
  selectedMessage?: SocketMessage;
  dispatch: SocketDispatch;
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
  dispatch,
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

  const prefillMessageComposer = () => {
    const validJSON = processJsonPayload(selectedMessage.payload).success;
    dispatch({
      type: 'PREFILL_MESSAGE_COMPOSER',
      payload: {
        composerPrefill: {
          destination: selectedMessage.endpoints.destination,
          payloadType: validJSON ? 'json' : 'raw',
          payload: selectedMessage.payload,
        },
      },
    });
  };

  return (
    <div className="h-full w-full">
      <ScrollArea className="h-full w-full">
        <MessageDetailWebSocket
          rawText={selectedMessage.payload}
          onCopyToClipboardClicked={copyPayloadToClipboard}
          onCopyToComposerClicked={prefillMessageComposer}
        ></MessageDetailWebSocket>
      </ScrollArea>
    </div>
  );
}
