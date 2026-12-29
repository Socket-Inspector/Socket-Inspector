import {
  createContext,
  useContext,
  useId,
  useImperativeHandle,
  useRef,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { cn } from '@socket-inspector/shadcn';
import { ScrollArea } from '@socket-inspector/shadcn/ScrollArea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@socket-inspector/shadcn/Table';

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

const DEFAULT_OVERSCAN = 10;

type DataGridInternalRowContextValue = {
  rowId: string;
  ariaRowIndex: number;
  rowHeight: number;
  isSelectable: boolean;
  isSelected: boolean;
  columnIndexById: ReadonlyMap<string, number>;
  onSelect: () => void;
};

const DataGridInternalRowContext = createContext<DataGridInternalRowContextValue | null>(null);

export function DataGrid<TRow>({
  ref,
  rows,
  columns,
  getRowKey,
  isRowSelectable,
  selectedRowKey,
  onSelectRow,
  renderRow,
  headerHeight,
  rowHeight,
  overscan = DEFAULT_OVERSCAN,
  'aria-label': ariaLabel,
  'data-testid': dataTestId,
}: DataGridProps<TRow>): ReactNode {
  'use no memo';

  const gridId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const checkRowSelectable = (row: TRow): boolean => {
    return isRowSelectable ? isRowSelectable(row) : true;
  };

  const columnIndexById = buildColumnIndexMap(columns);

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => {
      // If ScrollArea internals change, this selector may break; verify on upgrades.
      return (
        containerRef.current?.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]') ??
        null
      );
    },
    paddingStart: headerHeight,
    scrollPaddingStart: headerHeight,
    estimateSize: () => rowHeight,
    overscan,
    getItemKey: (index) => {
      const row = rows[index];
      return row !== undefined ? getRowKey(row) : index;
    },
  });

  const scrollToValidIndex = (index: number) => {
    if (!Number.isInteger(index) || index < 0 || index >= rows.length) {
      return;
    }
    rowVirtualizer.scrollToIndex(index);
  };

  useImperativeHandle(ref, () => ({
    scrollToIndex: (index: number) => {
      scrollToValidIndex(index);
    },
    scrollToKey: (key: string) => {
      const targetIndex = rows.findIndex((row) => getRowKey(row) === key);
      if (targetIndex !== -1) {
        rowVirtualizer.scrollToIndex(targetIndex);
      }
    },
  }));

  const virtualItems = rowVirtualizer.getVirtualItems();
  const firstVirtualItem = virtualItems[0];
  const lastVirtualItem = virtualItems.at(-1);

  const topSpacerHeight = firstVirtualItem ? Math.max(0, firstVirtualItem.start - headerHeight) : 0;
  const bottomSpacerHeight = lastVirtualItem
    ? Math.max(0, rowVirtualizer.getTotalSize() - lastVirtualItem.end)
    : 0;
  const spacerColSpan = Math.max(1, columns.length);

  const activeDescendantId = getActiveDescendantId({
    gridId,
    selectedRowKey,
    virtualItems,
    rows,
    getRowKey,
    checkRowSelectable,
  });

  const selectRowAtIndex = (targetIndex: number) => {
    const targetRow = rows[targetIndex];
    if (targetRow === undefined) {
      return;
    }
    rowVirtualizer.scrollToIndex(targetIndex);
    onSelectRow?.({ key: getRowKey(targetRow), row: targetRow });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }

    event.preventDefault();

    const currentSelectedIndex = findCurrentSelectedIndex({
      rows,
      selectedRowKey,
      getRowKey,
      checkRowSelectable,
    });

    if (event.key === 'ArrowDown') {
      const startIndex = currentSelectedIndex === -1 ? 0 : currentSelectedIndex + 1;
      const nextIndex = findNextSelectableIndex({
        rows,
        startIndex,
        checkRowSelectable,
      });
      if (nextIndex !== -1) {
        selectRowAtIndex(nextIndex);
      }
    } else if (currentSelectedIndex !== -1) {
      const previousIndex = findPreviousSelectableIndex({
        rows,
        startIndex: currentSelectedIndex - 1,
        checkRowSelectable,
      });
      if (previousIndex !== -1) {
        selectRowAtIndex(previousIndex);
      }
    }
  };

  return (
    <div ref={containerRef} className="flex h-full min-h-0 w-full flex-1">
      <ScrollArea className="min-h-0 w-full flex-1 [&_[data-slot=table-container]]:overflow-visible">
        <Table
          className="isolate table-fixed"
          role="grid"
          tabIndex={0}
          aria-label={ariaLabel}
          aria-colcount={columns.length}
          aria-rowcount={rows.length + 1}
          aria-multiselectable={false}
          aria-activedescendant={activeDescendantId}
          data-testid={dataTestId}
          onKeyDown={handleKeyDown}
        >
          <TableHeader role="rowgroup" className="[&_tr]:border-b-0">
            <TableRow
              role="row"
              aria-rowindex={1}
              className="hover:bg-transparent"
              style={{ height: headerHeight }}
            >
              {columns.map((column, colIndex) => (
                <TableHead
                  key={column.id}
                  role="columnheader"
                  aria-colindex={colIndex + 1}
                  className={cn(
                    'bg-background sticky top-0 z-10 h-auto px-2 py-0 text-xs shadow-[inset_0_-1px_0_0_var(--color-border)]',
                    column.headerClassName,
                  )}
                  style={{ height: headerHeight }}
                >
                  {column.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody role="rowgroup">
            {topSpacerHeight > 0 && (
              <TableRow aria-hidden="true" role="presentation">
                <TableCell
                  colSpan={spacerColSpan}
                  className="border-0 p-0"
                  style={{ height: topSpacerHeight }}
                />
              </TableRow>
            )}

            {virtualItems.map((virtualRow) => {
              const row = rows[virtualRow.index];
              if (row === undefined) {
                return null;
              }

              const key = getRowKey(row);
              const isSelectable = checkRowSelectable(row);
              const isSelected = isSelectable && key === selectedRowKey;

              const rowContext: DataGridRowContext = {
                key,
                index: virtualRow.index,
                isSelectable,
                isSelected,
              };

              const internalRowContext: DataGridInternalRowContextValue = {
                rowId: getRowDomId(gridId, key),
                ariaRowIndex: virtualRow.index + 2,
                rowHeight,
                isSelectable,
                isSelected,
                columnIndexById,
                onSelect: () => {
                  onSelectRow?.({ key, row });
                },
              };

              return (
                <DataGridInternalRowContext key={key} value={internalRowContext}>
                  {renderRow(row, rowContext)}
                </DataGridInternalRowContext>
              );
            })}

            {bottomSpacerHeight > 0 && (
              <TableRow aria-hidden="true" role="presentation">
                <TableCell
                  colSpan={spacerColSpan}
                  className="border-0 p-0"
                  style={{ height: bottomSpacerHeight }}
                />
              </TableRow>
            )}
          </TableBody>
        </Table>
      </ScrollArea>
    </div>
  );
}

export function DataGridRow({ onClick, style, ...props }: DataGridRowProps): ReactNode {
  const rowContext = useDataGridInternalRowContext('DataGridRow');

  return (
    <TableRow
      {...props}
      id={rowContext.rowId}
      role="row"
      aria-rowindex={rowContext.ariaRowIndex}
      aria-selected={rowContext.isSelectable ? rowContext.isSelected : undefined}
      data-state={rowContext.isSelected ? 'selected' : undefined}
      style={{ height: rowContext.rowHeight, ...style }}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && rowContext.isSelectable) {
          rowContext.onSelect();
        }
      }}
    />
  );
}

export function DataGridCell({
  columnId,
  className,
  style,
  ...props
}: DataGridCellProps): ReactNode {
  const rowContext = useDataGridInternalRowContext('DataGridCell');
  const ariaColIndex = rowContext.columnIndexById.get(columnId);

  if (ariaColIndex === undefined) {
    throw new Error(`DataGridCell columnId "${columnId}" does not match any column in DataGrid`);
  }

  return (
    <TableCell
      {...props}
      role="gridcell"
      aria-colindex={ariaColIndex}
      className={cn('overflow-hidden px-2 py-0 text-xs', className)}
      style={{ height: rowContext.rowHeight, ...style }}
    />
  );
}

function useDataGridInternalRowContext(componentName: string): DataGridInternalRowContextValue {
  const context = useContext(DataGridInternalRowContext);
  if (!context) {
    throw new Error(`${componentName} must be rendered within DataGrid renderRow`);
  }
  return context;
}

function buildColumnIndexMap(columns: ReadonlyArray<DataGridColumnDef>): Map<string, number> {
  const map = new Map<string, number>();
  for (let index = 0; index < columns.length; index++) {
    const column = columns[index];
    if (column) {
      map.set(column.id, index + 1);
    }
  }
  return map;
}

function getRowDomId(gridId: string, rowKey: string): string {
  return `${gridId}-row-${encodeURIComponent(rowKey)}`;
}

function getActiveDescendantId<TRow>({
  gridId,
  selectedRowKey,
  virtualItems,
  rows,
  getRowKey,
  checkRowSelectable,
}: {
  gridId: string;
  selectedRowKey: string | undefined;
  virtualItems: ReadonlyArray<{ index: number }>;
  rows: ReadonlyArray<TRow>;
  getRowKey: (row: TRow) => string;
  checkRowSelectable: (row: TRow) => boolean;
}): string | undefined {
  if (!selectedRowKey || virtualItems.length === 0) {
    return undefined;
  }

  const isSelectedRowMounted = virtualItems.some((item) => {
    const row = rows[item.index];
    if (row === undefined || !checkRowSelectable(row)) {
      return false;
    }
    return getRowKey(row) === selectedRowKey;
  });

  return isSelectedRowMounted ? getRowDomId(gridId, selectedRowKey) : undefined;
}

function findCurrentSelectedIndex<TRow>({
  rows,
  selectedRowKey,
  getRowKey,
  checkRowSelectable,
}: {
  rows: ReadonlyArray<TRow>;
  selectedRowKey: string | undefined;
  getRowKey: (row: TRow) => string;
  checkRowSelectable: (row: TRow) => boolean;
}): number {
  if (!selectedRowKey) {
    return -1;
  }

  return rows.findIndex((row) => checkRowSelectable(row) && getRowKey(row) === selectedRowKey);
}

function findNextSelectableIndex<TRow>({
  rows,
  startIndex,
  checkRowSelectable,
}: {
  rows: ReadonlyArray<TRow>;
  startIndex: number;
  checkRowSelectable: (row: TRow) => boolean;
}): number {
  for (let index = startIndex; index < rows.length; index++) {
    const row = rows[index];
    if (row !== undefined && checkRowSelectable(row)) {
      return index;
    }
  }
  return -1;
}

function findPreviousSelectableIndex<TRow>({
  rows,
  startIndex,
  checkRowSelectable,
}: {
  rows: ReadonlyArray<TRow>;
  startIndex: number;
  checkRowSelectable: (row: TRow) => boolean;
}): number {
  for (let index = startIndex; index >= 0; index--) {
    const row = rows[index];
    if (row !== undefined && checkRowSelectable(row)) {
      return index;
    }
  }
  return -1;
}
