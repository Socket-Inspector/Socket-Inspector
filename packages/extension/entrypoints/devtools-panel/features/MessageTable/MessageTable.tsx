import { useEffect, useRef, useState } from 'react';
import { Ban } from 'lucide-react';
import { ScrollArea } from '@socket-inspector/shadcn/ScrollArea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@socket-inspector/shadcn/Table';
import type { SocketCloseDetails, SocketDetails, SocketMessage } from '@/domain/socket';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@socket-inspector/shadcn/ContextMenu';
import { TableActions, type MessageFilterOption } from './MessageTableActions';
import { MessageDirectionIcon } from './MessageDirectionIcon';
import { copyToClipboard } from '@/utils/helpers';
import { messageTableCloseCodeItems } from './messageTableCloseCodes';
import { CustomMessageBadge } from './CustomMessageBadge';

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
  const containerRef = useRef<HTMLDivElement | null>(null);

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

  const TABLE_HEADER_HEIGHT = 32;
  const TABLE_BODY_ROW_HEIGHT = 25;

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => {
      // If ScrollArea internals change, this selector may break; verify on upgrades.
      return containerRef.current?.querySelector('[data-slot="scroll-area-viewport"]') ?? null;
    },
    paddingStart: TABLE_HEADER_HEIGHT,
    scrollPaddingStart: TABLE_HEADER_HEIGHT,
    estimateSize: () => TABLE_BODY_ROW_HEIGHT,
    overscan: 10,
    getItemKey: (index) => {
      const row = rows[index];
      return row ? getRowKey(row) : index;
    },
  });

  const virtualItems = rowVirtualizer.getVirtualItems();
  const firstVirtualItem = virtualItems[0];
  const lastVirtualItem = virtualItems.at(-1);

  const selectNextMessage = () => {
    const firstMessage = filteredMessages[0];
    if (!firstMessage) {
      return;
    }

    if (!selectedMessageId) {
      // If no message is selected yet, select the first message
      onSelectMessage(firstMessage.id);
      return;
    }

    const currentIndex = filteredMessages.findIndex((message) => message.id === selectedMessageId);

    if (currentIndex === -1) {
      return;
    }

    const nextIndex = currentIndex + 1;
    const nextMessage = filteredMessages[nextIndex];

    if (!nextMessage) {
      return;
    }

    rowVirtualizer.scrollToIndex(nextIndex);
    onSelectMessage(nextMessage.id);
  };

  const selectPreviousMessage = () => {
    const firstMessage = filteredMessages[0];
    if (!firstMessage) {
      return;
    }

    if (!selectedMessageId) {
      return;
    }

    const currentIndex = filteredMessages.findIndex((message) => message.id === selectedMessageId);

    if (currentIndex === -1) {
      return;
    }

    const previousIndex = currentIndex - 1;
    const previousMessage = filteredMessages[previousIndex];

    if (!previousMessage) {
      return;
    }

    rowVirtualizer.scrollToIndex(previousIndex);
    onSelectMessage(previousMessage.id);
  };

  const getPayloadPreviewId = (messageId: SocketMessage['id']) => `msg-${messageId}-preview`;

  const getActiveDescendant = () => {
    if (!selectedMessageId || virtualItems.length === 0) {
      return undefined;
    }

    const isSelectedIndexMounted = virtualItems.some((item) => {
      const messageId = filteredMessages[item.index]?.id;
      return messageId === selectedMessageId;
    });

    return isSelectedIndexMounted ? `cell-${selectedMessageId}-c1` : undefined;
  };

  // scroll table when custom message arrives
  useEffect(() => {
    if (!unseenCustomMessageId) {
      return;
    }
    const scrollIndex = filteredMessages.findLastIndex((m) => m.id === unseenCustomMessageId);
    if (scrollIndex > -1) {
      rowVirtualizer.scrollToIndex(scrollIndex);
    }
    onCustomMessageSeen();
  }, [unseenCustomMessageId, filteredMessages, rowVirtualizer, onCustomMessageSeen]);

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
      ></TableActions>
      <div ref={containerRef} className="flex min-h-0 w-full flex-1">
        <ScrollArea className="min-h-0 w-full flex-1">
          <Table
            className="table-fixed"
            role="grid"
            tabIndex={0}
            aria-label="Captured Messages"
            aria-colcount={2}
            aria-rowcount={rows.length + 1}
            aria-multiselectable={false}
            aria-activedescendant={getActiveDescendant()}
            data-testid="message-table"
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                selectPreviousMessage();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                selectNextMessage();
              }
            }}
          >
            <TableHeader role="rowgroup">
              <TableRow role="row" aria-rowindex={1}>
                <TableHead role="columnheader" aria-colindex={1} className="h-8 px-2 py-1 text-xs">
                  Data
                </TableHead>
                <TableHead
                  role="columnheader"
                  aria-colindex={2}
                  className="h-8 w-25 px-2 py-1 text-xs"
                >
                  Time
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody role="rowgroup">
              {firstVirtualItem && (
                <TableRow aria-hidden role="presentation">
                  <TableCell
                    colSpan={2}
                    className="border-0 p-0"
                    style={{
                      height: Math.max(0, firstVirtualItem.start - TABLE_HEADER_HEIGHT),
                    }}
                  ></TableCell>
                </TableRow>
              )}

              {virtualItems.map((virtualRow) => {
                const row = rows[virtualRow.index];
                if (!row) {
                  return null;
                }
                if (row.type === 'close') {
                  return (
                    <TableRow
                      key={virtualRow.key}
                      className="text-muted-foreground hover:bg-transparent"
                      role="row"
                      aria-rowindex={virtualRow.index + 2}
                      data-testid="message-table-close-row"
                    >
                      <TableCell
                        role="gridcell"
                        aria-colindex={1}
                        className="flex items-center space-x-2 px-2 py-1 text-xs"
                      >
                        <Ban aria-hidden className="h-4 w-4 flex-none shrink-0 text-red-400" />
                        <span className="min-w-0 flex-1 truncate">{row.displayText}</span>
                      </TableCell>
                      <TableCell
                        role="gridcell"
                        aria-colindex={2}
                        className="px-2 py-1 text-xs tabular-nums"
                      >
                        {formatTimestamp(row.timestampISO)}
                      </TableCell>
                    </TableRow>
                  );
                }
                const { message } = row;
                return (
                  <ContextMenu key={virtualRow.key}>
                    <ContextMenuTrigger asChild>
                      <TableRow
                        className="cursor-pointer"
                        id={`row-${message.id}`}
                        role="row"
                        aria-rowindex={virtualRow.index + 2}
                        aria-selected={message.id === selectedMessageId}
                        data-index={virtualRow.index}
                        data-state={message.id === selectedMessageId ? 'selected' : undefined}
                        onClick={() => {
                          onSelectMessage(message.id);
                        }}
                      >
                        <TableCell
                          id={`cell-${message.id}-c1`}
                          role="gridcell"
                          aria-colindex={1}
                          className="flex items-center space-x-2 px-2 py-1 text-xs"
                        >
                          <MessageDirectionIcon
                            direction={message.endpoints.destination === 'server' ? 'up' : 'down'}
                          ></MessageDirectionIcon>
                          {message.endpoints.source === 'chrome_extension' && (
                            <CustomMessageBadge />
                          )}
                          <span
                            className="min-w-0 flex-1 truncate"
                            id={getPayloadPreviewId(message.id)}
                          >
                            {payloadPreview(message.payload)}
                          </span>
                        </TableCell>
                        <TableCell
                          role="gridcell"
                          aria-colindex={2}
                          className="px-2 py-1 text-xs tabular-nums"
                        >
                          {formatTimestamp(message.timestampISO)}
                        </TableCell>
                      </TableRow>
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
              })}

              {lastVirtualItem && (
                <TableRow aria-hidden role="presentation">
                  <TableCell
                    colSpan={2}
                    className="border-0 p-0"
                    style={{
                      height: rowVirtualizer.getTotalSize() - lastVirtualItem.end,
                    }}
                  ></TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </ScrollArea>
      </div>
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
