# DataGrid Component Contract

## 1. Overview & Motivation

[`MessageTable.tsx`](../packages/extension/entrypoints/devtools-panel/features/MessageTable/MessageTable.tsx) currently mixes two distinct concerns in one component:

1. **General-purpose virtualized data grid behavior**: scrollable viewport management, row virtualization, WCAG 2.1 AA ARIA grid semantics, single-row selection, keyboard navigation, and programmatic scrolling.
2. **Protocol-specific (WebSocket) UI and state**: toolbar controls (`TableActions`), search and direction filtering, close-row synthesis, direction icons, custom message badges, payload formatting, and row context menu actions.

As Socket Inspector adds views for additional protocols (such as a **Socket.IO** message table with columns like `Event`, `Namespace`, `Data`, and `Time`, plus protocol-specific lifecycle rows and context menus), duplicating grid virtualization, accessibility, and keyboard navigation across each view would be error-prone and hard to maintain.

This document defines the **public API, responsibility boundary, and behavioral contract** for a reusable `DataGrid` abstraction. Internal architecture, file decomposition, and implementation details are left to the implementing agent.

### Goals

- Extract general-purpose virtualized grid behavior into a reusable `DataGrid` component inside `packages/extension`.
- Enforce WCAG 2.1 AA ARIA grid invariants structurally so consumers cannot misconfigure roles, indices, or active-descendant tracking.
- Support **heterogeneous rows** (mixing selectable data rows with non-selectable status/lifecycle rows anywhere in the list).
- Operate on a single unified `rows` array so keyboard navigation, selection, and scrolling do not depend on parallel-array index assumptions.
- Preserve end-to-end TypeScript inference for consumer row types without casts or type erasure.
- Maintain compatibility with existing Playwright E2E selectors in [`messageTableModel.ts`](../packages/e2e-tests/models/messageTableModel.ts), React 19 + React Compiler, and repository coding guidelines.

### Non-Goals (MVP)

- Toolbar UI, search inputs, or domain filtering (owned by consumers or separate toolbar components).
- Row context menu ownership (`DataGrid` stays decoupled from Radix `ContextMenu`).
- Column sorting, column resizing, runtime column hiding/reordering, or consumer `colSpan` cells.
- Variable or dynamic row heights (fixed `headerHeight` and `rowHeight` only for MVP).
- Adopting a headless table library such as `@tanstack/react-table` (its features like sorting, grouping, and pagination are not needed for MVP).

---

## 2. Responsibility Boundary

| Concern | Owner |
| --- | --- |
| Scrollable container & row virtualization | `DataGrid` |
| Column header rendering & fixed header/row height alignment | `DataGrid` |
| WCAG 2.1 AA ARIA grid attributes & mounted-only `aria-activedescendant` | `DataGrid` / `DataGridRow` / `DataGridCell` |
| Single-row selection coordination & `ArrowUp`/`ArrowDown` navigation | `DataGrid` |
| Imperative scrolling (`scrollToKey`, `scrollToIndex`) | `DataGrid` (`ref` handle) |
| Landmark structure, heading, toolbar, search & filtering | Protocol consumer (`MessageTable`, etc.) |
| Building `rows` (e.g., union of data & status rows) and deciding selectability | Protocol consumer |
| Row styling variants, cell contents, and row `<ContextMenu>` wrapping | Protocol consumer (`renderRow`) |
| Domain-driven scroll triggers (e.g., scrolling to a newly sent custom message) | Protocol consumer (via `DataGridHandle`) |

---

## 3. Package Placement & Public API

`DataGrid` should live inside `packages/extension` (rather than `packages/shadcn`) because virtualization dependencies are only consumed by the extension.

All exports should be named exports using `type` definitions, React 19 ref-as-prop, and functions with at most two parameters.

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

export type DataGridRowProps = ComponentProps<'tr'> & {
  rowContext: DataGridRowContext;
};

export type DataGridCellProps = {
  id?: string;
  className?: string;
  children?: ReactNode;
};

export function DataGrid<TRow>(props: DataGridProps<TRow>): ReactNode;
export function DataGridRow(props: DataGridRowProps): ReactNode;
export function DataGridCell(props: DataGridCellProps): ReactNode;
```

*(Internal metadata needed to connect `DataGrid`, `DataGridRow`, and `DataGridCell`—such as ARIA row/column indices, active-descendant cell IDs, or click-selection handlers—is an implementation detail and does not need to be part of the consumer-facing contract.)*

### Key Contract Decisions

1. **Declarative `columns` schema + row-level `renderRow` on `<DataGrid>`**:
   - Defining `columns` as data lets `DataGrid` render headers and derive column counts/indices automatically.
   - Keeping `rows` and `renderRow` on `<DataGrid>` preserves full generic inference for `TRow`.
   - Rendering per row (rather than per-column `renderCell` callbacks) keeps heterogeneous row variants (e.g., `message` vs. `close`) co-located and makes per-row `<ContextMenu>` wrapping natural JSX.
2. **Selection and identity props live on `<DataGrid>`, not `<DataGridRow>`**:
   - Because rows are virtualized, `<DataGridRow>` is only mounted for visible rows. `DataGrid` needs `getRowKey`, `isRowSelectable`, `selectedRowKey`, and `onSelectRow` over the full `rows` array to support off-screen keyboard navigation, `scrollToKey`, and active-descendant tracking.
3. **`headerHeight` and `rowHeight` are required**:
   - Fixed-height virtualization depends on accurate pixel dimensions; making both required keeps the layout contract explicit and prevents header/virtualizer drift.
4. **Minimal `<DataGridCell>` API**:
   - Without consumer `colSpan`, each row's `<DataGridCell>` children map 1-to-1 to `columns`, so column indices are managed automatically rather than passed manually by consumers.
5. **Consumer-owned `<ContextMenu>`**:
   - Keeps `DataGrid` free of Radix `ContextMenu` coupling and lets consumers conditionally wrap only interactive rows with full access to Radix features.
6. **Grid-managed React keys**:
   - `DataGrid` manages React reconciliation keys for each rendered row using `getRowKey`, so consumers do not need to manually attach `key` to the root element returned by `renderRow`.
7. **Standard HTML attribute names**:
   - Uses `'aria-label'` and `'data-testid'` on `DataGridProps` for consistency with `DataGridRowProps` (`ComponentProps<'tr'>`).

---

## 4. Behavioral Contract

### 4.1 Layout & Virtualization

- `DataGrid` fills the available height and width of its parent flex container and renders a scrollable table region.
- Only rows within the visible scroll window (plus an optional `overscan` buffer) are mounted at a time.
- The rendered header height matches `headerHeight`, and scrolling accounts for the header offset so scrolled-to rows are not obscured beneath the header.
- Each row's `<DataGridCell>` children correspond 1-to-1 in order with `columns`.

### 4.2 Selection & Keyboard Navigation

- Selection is controlled via `selectedRowKey` and `onSelectRow`.
- `isRowSelectable` defaults to treating all rows as selectable when omitted. Non-selectable rows may appear at any position in `rows`.
- **Click selection**:
  - Clicking a selectable `<DataGridRow>` invokes `onSelectRow({ key, row })`.
  - Any consumer-supplied `onClick` handler on `<DataGridRow>` is still invoked.
  - Clicking a non-selectable `<DataGridRow>` does not trigger `onSelectRow`.
- **Keyboard navigation** (when the grid has focus):
  - **`ArrowDown`**: Prevents default scroll behavior. If `selectedRowKey` is unset or not present in `rows`, selects the first selectable row. Otherwise, selects the next selectable row after the current selection, skipping non-selectable rows. Scrolls the newly selected row into view.
  - **`ArrowUp`**: Prevents default scroll behavior. If `selectedRowKey` is present in `rows`, selects the previous selectable row before the current selection, skipping non-selectable rows. Scrolls the newly selected row into view.
  - If no selectable target exists in the requested direction, selection remains unchanged.

### 4.3 Imperative Scrolling (`DataGridHandle`)

- `scrollToKey(key)`: Locates the row matching `key` via `getRowKey` and scrolls it into view. No-op if `key` is not found in `rows`.
- `scrollToIndex(index)`: Scrolls the row at `index` into view. No-op if `index` is out of bounds (`< 0` or `>= rows.length`).

### 4.4 Composition with `asChild` Wrappers

- `<DataGridRow>` forwards its `ref`, event handlers, and HTML attributes to its underlying `<tr>` element so it composes with `asChild` triggers such as Radix `<ContextMenuTrigger asChild>`.
- **Selected-state resilience**: Opening or closing a Radix `ContextMenu` on a selected row overwrites the element's `data-state` attribute (`"open"` / `"closed"`). Selected-row visual styling must not break when `data-state` is overwritten.

---

## 5. Accessibility & Compatibility Requirements

### 5.1 WCAG 2.1 AA ARIA Grid Semantics

The rendered DOM must satisfy the following observable contract:

- **Grid container (`<table>`)**:
  - `role="grid"`, keyboard-focusable (`tabIndex={0}`), `aria-label`, `aria-multiselectable="false"`, and optional `data-testid`.
  - `aria-colcount` equals `columns.length`.
  - `aria-rowcount` equals `rows.length + 1` (header row plus all rows in `rows`, including unmounted virtualized rows).
  - `aria-activedescendant` references the active cell ID of the selected row **only while that row is currently mounted**; when no row is selected or the selected row is scrolled out of the virtual window, `aria-activedescendant` must be omitted so it never references a missing DOM node.
- **Header**:
  - Header group has `role="rowgroup"`.
  - Header row has `role="row"` and `aria-rowindex="1"`.
  - Column header cells have `role="columnheader"` and 1-based `aria-colindex`.
- **Body & data rows**:
  - Body group has `role="rowgroup"`.
  - Rendered `<DataGridRow>` elements have `role="row"` and 1-based `aria-rowindex` equal to `index + 2`.
  - Selectable rows expose `aria-selected` (`"true"` when selected, `"false"` otherwise).
  - Rendered `<DataGridCell>` elements have `role="gridcell"` and 1-based `aria-colindex`.
  - Any non-data rows rendered inside `<tbody>` (for example, virtualization spacers) must have `aria-hidden="true"` and `role="presentation"`.

### 5.2 Existing Test & Platform Compatibility

- **E2E selectors**: Must remain compatible with [`messageTableModel.ts`](../packages/e2e-tests/models/messageTableModel.ts), which queries:
  - the table via `data-testid`
  - visible data rows via `tbody tr:not([aria-hidden="true"])`
  - selected rows via `tbody tr[aria-selected="true"]`
  - rows and cells via `role="row"` and `role="gridcell"`
- **Tooling & style**: Must work cleanly with React 19, React Compiler (`babel-plugin-react-compiler`), `@socket-inspector/shadcn` primitives, and repository coding guidelines (no `switch` statements, <= 2 parameters per function, internal helpers below exports).

---

## 6. Usage Examples

### 6.1 WebSocket `MessageTable`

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
      renderRow={(row, rowContext) => {
        if (row.type === 'close') {
          return (
            <DataGridRow
              rowContext={rowContext}
              className="text-muted-foreground hover:bg-transparent"
              data-testid="message-table-close-row"
            >
              <DataGridCell className="flex items-center space-x-2">
                <Ban aria-hidden className="h-4 w-4 flex-none shrink-0 text-red-400" />
                <span className="min-w-0 flex-1 truncate">{row.displayText}</span>
              </DataGridCell>
              <DataGridCell className="tabular-nums">
                {formatTimestamp(row.timestampISO)}
              </DataGridCell>
            </DataGridRow>
          );
        }

        const { message } = row;
        return (
          <ContextMenu>
            <ContextMenuTrigger asChild>
              <DataGridRow
                rowContext={rowContext}
                id={`row-${message.id}`}
                className="cursor-pointer"
              >
                <DataGridCell className="flex items-center space-x-2">
                  <MessageDirectionIcon
                    direction={message.endpoints.destination === 'server' ? 'up' : 'down'}
                  />
                  {message.endpoints.source === 'chrome_extension' && <CustomMessageBadge />}
                  <span className="min-w-0 flex-1 truncate" id={getPayloadPreviewId(message.id)}>
                    {payloadPreview(message.payload)}
                  </span>
                </DataGridCell>
                <DataGridCell className="tabular-nums">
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

### 6.2 Future Protocol Table (`SocketIOMessageTable`)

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
  renderRow={(row, rowContext) => {
    if (row.type === 'lifecycle') {
      return (
        <DataGridRow rowContext={rowContext} className="text-muted-foreground hover:bg-transparent">
          <DataGridCell>{row.eventLabel}</DataGridCell>
          <DataGridCell>{row.namespace}</DataGridCell>
          <DataGridCell className="truncate">{row.summary}</DataGridCell>
          <DataGridCell className="tabular-nums">{formatTimestamp(row.timestampISO)}</DataGridCell>
        </DataGridRow>
      );
    }

    return (
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <DataGridRow rowContext={rowContext} className="cursor-pointer">
            <DataGridCell>{/* direction icon + event name */}</DataGridCell>
            <DataGridCell>{row.packet.namespace}</DataGridCell>
            <DataGridCell className="truncate">{row.packet.argsPreview}</DataGridCell>
            <DataGridCell className="tabular-nums">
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
