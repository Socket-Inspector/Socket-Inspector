# DataGrid Component Contract

## 1. Overview & Motivation

[`MessageTable.tsx`](../packages/extension/entrypoints/devtools-panel/features/MessageTable/MessageTable.tsx) currently combines two distinct concerns:

1. **General-purpose virtualized data grid behavior**: viewport virtualization, WCAG 2.1 AA ARIA grid semantics, single-row selection, keyboard navigation, and programmatic scrolling.
2. **WebSocket-specific UI and state**: toolbar controls (`TableActions`), search and direction filtering, close-row synthesis, direction icons, custom message badges, payload formatting, and row context menus.

As Socket Inspector adds views for additional protocols (such as a Socket.IO table with protocol-specific columns, lifecycle rows, and context menus), duplicating virtualization, accessibility, and keyboard navigation in each table would be error-prone and difficult to maintain.

`DataGrid` extracts the general-purpose virtualized grid into a reusable component in `packages/extension`, while leaving toolbars, filtering, row rendering, and context menus to protocol-specific consumers.

### Non-Goals (MVP)

- Built-in toolbars, search inputs, or domain filtering.
- Built-in context menu ownership (`DataGrid` composes with consumer-provided wrappers instead).
- Column sorting, resizing, reordering, or `colSpan` cells.
- Dynamic/variable row heights (fixed `headerHeight` and `rowHeight` only).

---

## 2. API Contract

```ts
import type { ComponentProps, ReactNode, Ref } from 'react';

export type DataGridHandle = {
  scrollToKey: (key: string) => void;
  scrollToIndex: (index: number) => void;
};

export type DataGridColumnDef = {
  id: string;
  header: ReactNode;
  headerClassName?: string;
};

export type DataGridRowContext = {
  key: string;
  index: number;
  isSelectable: boolean;
  isSelected: boolean;
};

export type DataGridProps<TRow> = {
  ref?: Ref<DataGridHandle>;
  rows: ReadonlyArray<TRow>;
  columns: ReadonlyArray<DataGridColumnDef>;
  getRowKey: (row: TRow) => string;
  isRowSelectable?: (row: TRow) => boolean;
  selectedRowKey?: string;
  onSelectRow?: (selection: { key: string; row: TRow }) => void;
  renderRow: (row: TRow, rowContext: DataGridRowContext) => ReactNode;
  headerHeight: number;
  rowHeight: number;
  overscan?: number;
  'aria-label': string;
  'data-testid'?: string;
};

export type DataGridRowProps = Omit<
  ComponentProps<'tr'>,
  'id' | 'role' | 'aria-rowindex' | 'aria-selected' | 'data-state'
>;

export type DataGridCellProps = Omit<ComponentProps<'td'>, 'role' | 'aria-colindex' | 'colSpan'> & {
  columnId: string;
};

export function DataGrid<TRow>(props: DataGridProps<TRow>): ReactNode;
export function DataGridRow(props: DataGridRowProps): ReactNode;
export function DataGridCell(props: DataGridCellProps): ReactNode;
```

### Contract Expectations

- **Columns & Row Rendering**: `columns` defines the header cells and column order. For each visible item, `renderRow(row, rowContext)` returns a `<DataGridRow>` containing `<DataGridCell columnId="...">` children matching `columns`. `DataGrid` manages React keys for rendered rows using `getRowKey` (which must return a unique, non-empty string per row).
- **Sizing & Virtualization**: `DataGrid` fills its parent container, renders a sticky header of `headerHeight` pixels, and virtualizes body rows at fixed `rowHeight` pixels (with optional `overscan`).
- **Heterogeneous Rows & Selection**: `rows` may mix selectable data rows and non-selectable status/lifecycle rows at any position (`isRowSelectable` defaults to `true`). Selection is controlled via `selectedRowKey` and `onSelectRow`:
  - Clicking a selectable row calls `onSelectRow({ key, row })`. Clicking a non-selectable row does not change selection.
  - When focused, `ArrowDown` and `ArrowUp` move selection to the next or previous selectable row (skipping non-selectable rows) and scroll it into view. When no current selection exists in `rows`, `ArrowDown` selects the first selectable row.
- **Imperative Scrolling**: `ref` exposes `scrollToKey(key)` and `scrollToIndex(index)` to scroll a target row into view (no-op if not found / out of bounds).
- **Composition & Accessibility**: `<DataGridRow>` composes cleanly as a child of `asChild` triggers (such as Radix `<ContextMenuTrigger asChild>`). `DataGrid`, `DataGridRow`, and `DataGridCell` own WCAG 2.1 AA ARIA grid roles, row/column counts and indices, selection state, and active-descendant tracking without consumer wiring.

---

## 3. Usage Examples

### 3.1 WebSocket `MessageTable`

```tsx
const MESSAGE_TABLE_COLUMNS: ReadonlyArray<DataGridColumnDef> = [
  { id: 'data', header: 'Data' },
  { id: 'time', header: 'Time', headerClassName: 'w-25' },
];

// Inside MessageTable:
const gridRef = useRef<DataGridHandle>(null);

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
    <TableActions {/* ... */} />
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
      headerHeight={32}
      rowHeight={25}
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
            <ContextMenuContent>{/* WebSocket row actions */}</ContextMenuContent>
          </ContextMenu>
        );
      }}
    />
  </main>
);
```

### 3.2 Future Protocol Table (`SocketIOMessageTable`)

```tsx
const SOCKET_IO_COLUMNS: ReadonlyArray<DataGridColumnDef> = [
  { id: 'event', header: 'Event', headerClassName: 'w-36' },
  { id: 'namespace', header: 'Namespace', headerClassName: 'w-28' },
  { id: 'data', header: 'Data' },
  { id: 'time', header: 'Time', headerClassName: 'w-25' },
];

<DataGrid
  ref={gridRef}
  rows={sioRows}
  columns={SOCKET_IO_COLUMNS}
  getRowKey={getSocketIORowKey}
  isRowSelectable={(row) => row.type === 'packet'}
  selectedRowKey={selectedPacketId}
  onSelectRow={({ key }) => {
    onSelectPacket(key);
  }}
  headerHeight={32}
  rowHeight={25}
  aria-label="Captured Socket.IO Packets"
  data-testid="message-table"
  renderRow={(row) => {
    if (row.type === 'lifecycle') {
      return (
        <DataGridRow className="text-muted-foreground hover:bg-transparent">
          <DataGridCell columnId="event">{row.eventLabel}</DataGridCell>
          <DataGridCell columnId="namespace">{row.namespace}</DataGridCell>
          <DataGridCell columnId="data" className="truncate">
            {row.summary}
          </DataGridCell>
          <DataGridCell columnId="time" className="tabular-nums">
            {formatTimestamp(row.timestampISO)}
          </DataGridCell>
        </DataGridRow>
      );
    }

    return (
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <DataGridRow className="cursor-pointer">
            <DataGridCell columnId="event">{/* direction icon + event name */}</DataGridCell>
            <DataGridCell columnId="namespace">{row.packet.namespace}</DataGridCell>
            <DataGridCell columnId="data" className="truncate">
              {row.packet.argsPreview}
            </DataGridCell>
            <DataGridCell columnId="time" className="tabular-nums">
              {formatTimestamp(row.packet.timestampISO)}
            </DataGridCell>
          </DataGridRow>
        </ContextMenuTrigger>
        <ContextMenuContent>{/* Socket.IO row actions */}</ContextMenuContent>
      </ContextMenu>
    );
  }}
/>;
```
