import { useEffect, useRef, useState } from 'react';
import { Ban } from 'lucide-react';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@socket-inspector/shadcn/ContextMenu';
import {
  DataGrid,
  DataGridCell,
  DataGridRow,
  type DataGridColumnDef,
  type DataGridHandle,
} from '@/components/DataGrid';
import type { SocketCloseDetails, SocketDetails, SocketMessage } from '@/domain/socket';
import { copyToClipboard } from '@/utils/helpers';
import { CustomMessageBadge } from './CustomMessageBadge';
import { MessageDirectionIcon } from './MessageDirectionIcon';
import { TableActions, type MessageFilterOption } from './MessageTableActions';
import { messageTableCloseCodeItems } from './messageTableCloseCodes';

export type MessageTableProps = {
  socket: SocketDetails;
  messages: Array<SocketMessage>;
  selectedMessageId?: SocketMessage['id'];
  unseenCustomMessageId?: SocketMessage['id'];
  onSelectMessage: (messageId: SocketMessage['id']) => void;
  onFilterChange: () => void;
  onSearchChange: () => void;
  onClearMessages: () => void;
  onTogglePause: () => void;
  onCopyToComposer: (message: SocketMessage) => void;
  onCustomMessageSeen: () => void;
};

type MessageTableRow =
  | { type: 'message'; message: SocketMessage }
  | { type: 'close'; displayText: string; timestampISO: string };

export function MessageTable({
  socket,
  messages,
  selectedMessageId,
  unseenCustomMessageId,
  onSelectMessage,
  onFilterChange,
  onSearchChange,
  onClearMessages,
  onTogglePause,
  onCopyToComposer,
  onCustomMessageSeen,
}: MessageTableProps) {
  const gridRef = useRef<DataGridHandle>(null);

  const MESSAGE_TABLE_COLUMNS: ReadonlyArray<DataGridColumnDef> = [
    { id: 'data', header: 'Data' },
    { id: 'time', header: 'Time', headerClassName: 'w-25' },
  ];
  const TABLE_HEADER_HEIGHT = 32;
  const TABLE_BODY_ROW_HEIGHT = 25;

  const [searchText, setSearchText] = useState('');
  const [filterValue, setFilterValue] = useState<MessageFilterOption>('all');

  const matchesSearch = (text: string) => text.toLowerCase().includes(searchText.toLowerCase());

  const filteredMessages = messages
    .filter((message) => matchesSearch(message.payload))
    .filter(
      (message) =>
        filterValue === 'all' ||
        (filterValue === 'received' && message.endpoints.destination === 'client') ||
        (filterValue === 'sent' && message.endpoints.destination === 'server'),
    );

  const rows: Array<MessageTableRow> = filteredMessages.map((message) => ({
    type: 'message',
    message,
  }));

  if (socket.status === 'CLOSED') {
    const closeDetails = socket.closeDetails;
    const closeRowText = getCloseRowText(closeDetails);
    // the close row only has to match search text, not direction filter
    if (matchesSearch(closeRowText)) {
      rows.push({
        type: 'close',
        displayText: closeRowText,
        timestampISO: closeDetails.timestampISO,
      });
    }
  }

  // scroll table when custom message arrives
  useEffect(() => {
    if (!unseenCustomMessageId) {
      return;
    }
    gridRef.current?.scrollToKey(unseenCustomMessageId);
    onCustomMessageSeen();
  }, [unseenCustomMessageId, onCustomMessageSeen]);

  return (
    <main className="flex h-full w-full flex-col" aria-labelledby="websocket-messages-heading">
      <h1 id="websocket-messages-heading" className="sr-only">
        WebSocket Messages
      </h1>
      <TableActions
        searchText={searchText}
        filterValue={filterValue}
        isPaused={socket.isPaused}
        onClear={() => {
          onClearMessages();
        }}
        onFilterChange={(value) => {
          setFilterValue(value);
          onFilterChange();
        }}
        onSearchChange={(value) => {
          setSearchText(value);
          onSearchChange();
        }}
        onPauseToggle={() => {
          onTogglePause();
        }}
      />
      <DataGrid
        ref={gridRef}
        rows={rows}
        columns={MESSAGE_TABLE_COLUMNS}
        getRowKey={getRowKey}
        isRowSelectable={(row) => row.type === 'message'}
        selectedRowKey={selectedMessageId}
        onSelectRow={({ key }) => {
          onSelectMessage(key);
        }}
        headerHeight={TABLE_HEADER_HEIGHT}
        rowHeight={TABLE_BODY_ROW_HEIGHT}
        aria-label="Captured Messages"
        data-testid="message-table"
        renderRow={(row) => {
          if (row.type === 'close') {
            return (
              <DataGridRow
                className="text-muted-foreground hover:bg-transparent"
                data-testid="message-table-close-row"
              >
                <DataGridCell columnId="data">
                  <div className="flex items-center space-x-2">
                    <Ban aria-hidden className="h-4 w-4 flex-none shrink-0 text-red-400" />
                    <span className="min-w-0 flex-1 truncate">{row.displayText}</span>
                  </div>
                </DataGridCell>
                <DataGridCell columnId="time" className="tabular-nums">
                  {formatTimestamp(row.timestampISO)}
                </DataGridCell>
              </DataGridRow>
            );
          }
          const { message } = row;
          return (
            <ContextMenu>
              <ContextMenuTrigger asChild>
                <DataGridRow className="cursor-pointer">
                  <DataGridCell columnId="data">
                    <div className="flex items-center space-x-2">
                      <MessageDirectionIcon
                        direction={message.endpoints.destination === 'server' ? 'up' : 'down'}
                      />
                      {message.endpoints.source === 'chrome_extension' && <CustomMessageBadge />}
                      <span className="min-w-0 flex-1 truncate">
                        {payloadPreview(message.payload)}
                      </span>
                    </div>
                  </DataGridCell>
                  <DataGridCell columnId="time" className="tabular-nums">
                    {formatTimestamp(message.timestampISO)}
                  </DataGridCell>
                </DataGridRow>
              </ContextMenuTrigger>
              <ContextMenuContent>
                <ContextMenuItem
                  onSelect={() => {
                    void copyToClipboard(message.payload);
                  }}
                >
                  Copy to Clipboard
                </ContextMenuItem>
                <ContextMenuItem
                  onSelect={() => {
                    onCopyToComposer(message);
                  }}
                >
                  Copy to Message Composer
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          );
        }}
      />
    </main>
  );
}

function formatTimestamp(timestampISO: string): string {
  const date = new Date(timestampISO);
  return date.toLocaleTimeString(undefined, {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    fractionalSecondDigits: 3,
  });
}

/** Prevent enormous strings from being inserted into DOM */
function payloadPreview(payload: string): string {
  const PREVIEW_MAX = 4000;
  return payload.length > PREVIEW_MAX ? `${payload.slice(0, PREVIEW_MAX)}…` : payload;
}

function getRowKey(row: MessageTableRow): string {
  if (row.type === 'close') {
    return 'CLOSE_ROW_KEY';
  }
  return row.message.id;
}

function getCloseRowText(closeDetails: SocketCloseDetails): string {
  const label = messageTableCloseCodeItems.find((item) => item.code === closeDetails.code)?.label;
  const codeText = label ? `${closeDetails.code} ${label}` : `${closeDetails.code}`;
  const reasonText = closeDetails.reason ? ` — ${closeDetails.reason}` : '';
  return `Connection Closed: ${codeText}${reasonText}`;
}
