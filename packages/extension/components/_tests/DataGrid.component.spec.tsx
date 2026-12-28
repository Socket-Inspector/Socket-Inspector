import { createRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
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
  type DataGridProps,
  type DataGridRowContext,
} from '../DataGrid';

type ProtocolRow =
  | {
      type: 'packet';
      id: string;
      event: string;
      namespace: string;
      data: string;
    }
  | {
      type: 'lifecycle';
      id: string;
      label: string;
      namespace: string;
      summary: string;
    };

const PROTOCOL_COLUMNS: ReadonlyArray<DataGridColumnDef> = [
  { id: 'event', header: 'Event', headerClassName: 'w-28' },
  { id: 'namespace', header: 'Namespace', headerClassName: 'w-24' },
  { id: 'data', header: <span>Payload</span> },
];

describe('DataGrid', () => {
  it('renders multi-column headers, cells, row contexts, and WCAG ARIA grid attributes', async () => {
    const observedContexts: Array<DataGridRowContext> = [];
    const rows: Array<ProtocolRow> = [
      createPacketRow({ id: 'pkt-1', event: 'chat:msg', namespace: '/chat', data: 'hello' }),
      createLifecycleRow({
        id: 'life-1',
        label: 'Reconnecting',
        namespace: '/chat',
        summary: 'attempt 1',
      }),
      createPacketRow({ id: 'pkt-2', event: 'chat:ack', namespace: '/chat', data: 'ok' }),
    ];

    const screen = await render(
      <div style={{ height: 300, width: 640 }}>
        <DataGrid
          rows={rows}
          columns={PROTOCOL_COLUMNS}
          getRowKey={(row) => row.id}
          isRowSelectable={(row) => row.type === 'packet'}
          selectedRowKey="pkt-2"
          headerHeight={36}
          rowHeight={28}
          aria-label="Captured Packets"
          data-testid="protocol-grid"
          renderRow={(row, context) => {
            observedContexts.push(context);
            return renderProtocolRow(row);
          }}
        />
      </div>,
    );

    const grid = screen.getByTestId('protocol-grid');
    await expect.element(grid).toHaveAttribute('role', 'grid');
    await expect.element(grid).toHaveAttribute('tabindex', '0');
    await expect.element(grid).toHaveAttribute('aria-label', 'Captured Packets');
    await expect.element(grid).toHaveAttribute('aria-multiselectable', 'false');
    await expect.element(grid).toHaveAttribute('aria-colcount', '3');
    await expect.element(grid).toHaveAttribute('aria-rowcount', '4');

    const headers = grid.getByRole('columnheader');
    await expect.element(headers.nth(0)).toHaveTextContent('Event');
    await expect.element(headers.nth(0)).toHaveAttribute('aria-colindex', '1');
    await expect.element(headers.nth(1)).toHaveTextContent('Namespace');
    await expect.element(headers.nth(1)).toHaveAttribute('aria-colindex', '2');
    await expect.element(headers.nth(2)).toHaveTextContent('Payload');
    await expect.element(headers.nth(2)).toHaveAttribute('aria-colindex', '3');

    const visibleRows = getVisibleBodyRows(grid.element());
    expect(visibleRows).toHaveLength(3);

    expect(visibleRows[0]?.getAttribute('aria-rowindex')).toBe('2');
    expect(visibleRows[0]?.getAttribute('aria-selected')).toBe('false');
    expect(visibleRows[0]?.hasAttribute('data-state')).toBe(false);

    expect(visibleRows[1]?.getAttribute('aria-rowindex')).toBe('3');
    expect(visibleRows[1]?.hasAttribute('aria-selected')).toBe(false);
    expect(visibleRows[1]?.hasAttribute('data-state')).toBe(false);

    expect(visibleRows[2]?.getAttribute('aria-rowindex')).toBe('4');
    expect(visibleRows[2]?.getAttribute('aria-selected')).toBe('true');
    expect(visibleRows[2]?.getAttribute('data-state')).toBe('selected');

    for (const row of visibleRows) {
      const cells = row.querySelectorAll('[role="gridcell"]');
      expect(cells).toHaveLength(3);
      expect(cells[0]?.getAttribute('aria-colindex')).toBe('1');
      expect(cells[1]?.getAttribute('aria-colindex')).toBe('2');
      expect(cells[2]?.getAttribute('aria-colindex')).toBe('3');
    }

    expect(observedContexts).toEqual([
      { key: 'pkt-1', index: 0, isSelectable: true, isSelected: false },
      { key: 'life-1', index: 1, isSelectable: false, isSelected: false },
      { key: 'pkt-2', index: 2, isSelectable: true, isSelected: true },
    ]);
  });

  it('defaults isRowSelectable to true when omitted and passes { key, row } on click', async () => {
    const rows = [
      { id: 'r-1', name: 'Alpha' },
      { id: 'r-2', name: 'Beta' },
    ];
    const onSelectRow = vi.fn();

    const screen = await render(
      <div style={{ height: 200, width: 400 }}>
        <DataGrid
          rows={rows}
          columns={[{ id: 'name', header: 'Name' }]}
          getRowKey={(row) => row.id}
          onSelectRow={onSelectRow}
          headerHeight={32}
          rowHeight={24}
          aria-label="Simple Grid"
          data-testid="simple-grid"
          renderRow={(row) => (
            <DataGridRow>
              <DataGridCell columnId="name">{row.name}</DataGridCell>
            </DataGridRow>
          )}
        />
      </div>,
    );

    const row1 = screen.getByRole('row', { name: 'Alpha' });
    const row2 = screen.getByRole('row', { name: 'Beta' });
    await expect.element(row1).toHaveAttribute('aria-selected', 'false');
    await expect.element(row2).toHaveAttribute('aria-selected', 'false');

    await row2.click();
    expect(onSelectRow).toHaveBeenCalledTimes(1);
    expect(onSelectRow).toHaveBeenCalledWith({ key: 'r-2', row: rows[1] });
  });

  it('navigates across heterogeneous rows with non-selectable rows at the start, middle, and end', async () => {
    const rows: Array<ProtocolRow> = [
      createLifecycleRow({ id: 'life-start', label: 'Connected' }),
      createPacketRow({ id: 'pkt-1', event: 'first' }),
      createLifecycleRow({ id: 'life-mid-1', label: 'Ping' }),
      createLifecycleRow({ id: 'life-mid-2', label: 'Pong' }),
      createPacketRow({ id: 'pkt-2', event: 'second' }),
      createLifecycleRow({ id: 'life-end', label: 'Disconnected' }),
    ];

    const onSelectRow = vi.fn();
    const screen = await render(<ControlledProtocolGrid rows={rows} onSelectRow={onSelectRow} />);

    const grid = screen.getByTestId('protocol-grid');
    (grid.element() as HTMLElement).focus();

    // Clicking a leading non-selectable row does not select it
    await screen.getByRole('row', { name: /Connected/ }).click();
    expect(onSelectRow).not.toHaveBeenCalled();

    // ArrowDown with no selection skips leading lifecycle row and selects pkt-1
    await userEvent.keyboard('{ArrowDown}');
    expect(onSelectRow).toHaveBeenLastCalledWith({ key: 'pkt-1', row: rows[1] });
    await expect
      .element(screen.getByRole('row', { name: /first/ }))
      .toHaveAttribute('aria-selected', 'true');

    // ArrowDown skips two consecutive middle lifecycle rows and selects pkt-2
    await userEvent.keyboard('{ArrowDown}');
    expect(onSelectRow).toHaveBeenLastCalledWith({ key: 'pkt-2', row: rows[4] });
    await expect
      .element(screen.getByRole('row', { name: /second/ }))
      .toHaveAttribute('aria-selected', 'true');

    // ArrowDown at the last selectable row ignores trailing lifecycle row
    await userEvent.keyboard('{ArrowDown}');
    expect(onSelectRow).toHaveBeenCalledTimes(2);

    // ArrowUp skips back over the two middle lifecycle rows to pkt-1
    await userEvent.keyboard('{ArrowUp}');
    expect(onSelectRow).toHaveBeenLastCalledWith({ key: 'pkt-1', row: rows[1] });

    // ArrowUp at the first selectable row ignores leading lifecycle row
    await userEvent.keyboard('{ArrowUp}');
    expect(onSelectRow).toHaveBeenCalledTimes(3);
  });

  it('ignores a selectedRowKey that targets a non-selectable row', async () => {
    const rows: Array<ProtocolRow> = [
      createLifecycleRow({ id: 'life-1', label: 'Connected' }),
      createPacketRow({ id: 'pkt-1', event: 'first' }),
    ];
    const onSelectRow = vi.fn();

    const screen = await render(
      <div style={{ height: 240, width: 500 }}>
        <DataGrid
          rows={rows}
          columns={PROTOCOL_COLUMNS}
          getRowKey={(row) => row.id}
          isRowSelectable={(row) => row.type === 'packet'}
          selectedRowKey="life-1"
          onSelectRow={onSelectRow}
          headerHeight={32}
          rowHeight={25}
          aria-label="Captured Packets"
          data-testid="protocol-grid"
          renderRow={renderProtocolRow}
        />
      </div>,
    );

    const grid = screen.getByTestId('protocol-grid');
    const lifecycleRow = screen.getByRole('row', { name: /Connected/ });
    await expect.element(lifecycleRow).not.toHaveAttribute('aria-selected');
    await expect.element(lifecycleRow).not.toHaveAttribute('data-state');
    await expect.element(grid).not.toHaveAttribute('aria-activedescendant');

    (grid.element() as HTMLElement).focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(onSelectRow).toHaveBeenCalledWith({ key: 'pkt-1', row: rows[1] });
  });

  it('virtualizes with custom headerHeight, rowHeight, and overscan while keeping header sticky', async () => {
    const HEADER_HEIGHT = 40;
    const ROW_HEIGHT = 30;
    const rows: Array<ProtocolRow> = Array.from({ length: 100 }, (_, index) =>
      createPacketRow({ id: `pkt-${index}`, event: `event-${index}` }),
    );

    const screen = await render(
      <div style={{ height: 220, width: 560 }}>
        <DataGrid
          rows={rows}
          columns={PROTOCOL_COLUMNS}
          getRowKey={(row) => row.id}
          selectedRowKey="pkt-0"
          headerHeight={HEADER_HEIGHT}
          rowHeight={ROW_HEIGHT}
          overscan={2}
          aria-label="Captured Packets"
          data-testid="protocol-grid"
          renderRow={renderProtocolRow}
        />
      </div>,
    );

    const grid = screen.getByTestId('protocol-grid');
    const gridElement = grid.element();
    const scrollContainer = findScrollContainer(gridElement);

    // 220px viewport - 40px header = 180px = 6 visible rows + 2 overscan = ~8-9 mounted rows
    const initialRows = getVisibleBodyRows(gridElement);
    expect(initialRows.length).toBeGreaterThanOrEqual(6);
    expect(initialRows.length).toBeLessThanOrEqual(12);

    for (const row of initialRows) {
      expect(row.getBoundingClientRect().height).toBeCloseTo(ROW_HEIGHT, 0);
    }

    expect(scrollContainer.scrollHeight).toBeCloseTo(HEADER_HEIGHT + rows.length * ROW_HEIGHT, -1);

    scrollContainer.scrollTop = 600;
    scrollContainer.dispatchEvent(new Event('scroll'));
    await expect.element(screen.getByText('event-0', { exact: true })).not.toBeInTheDocument();
    await expect.element(grid).not.toHaveAttribute('aria-activedescendant');

    const viewportTop = scrollContainer.getBoundingClientRect().top;
    for (let col = 0; col < PROTOCOL_COLUMNS.length; col++) {
      const headerRect = grid.getByRole('columnheader').nth(col).element().getBoundingClientRect();
      expect(headerRect.height).toBeCloseTo(HEADER_HEIGHT, 0);
      expect(headerRect.top).toBeCloseTo(viewportTop, 0);
    }
  });

  it('supports imperative scrollToKey and scrollToIndex and safely ignores invalid targets', async () => {
    const gridRef = createRef<DataGridHandle>();
    const rows: Array<ProtocolRow> = Array.from({ length: 100 }, (_, index) =>
      index === 99
        ? createLifecycleRow({ id: 'life-final', label: 'final-lifecycle-row' })
        : createPacketRow({ id: `pkt-${index}`, event: `event-${index}` }),
    );

    const screen = await render(
      <div style={{ height: 220, width: 560 }}>
        <DataGrid
          ref={gridRef}
          rows={rows}
          columns={PROTOCOL_COLUMNS}
          getRowKey={(row) => row.id}
          isRowSelectable={(row) => row.type === 'packet'}
          headerHeight={32}
          rowHeight={25}
          aria-label="Captured Packets"
          data-testid="protocol-grid"
          renderRow={renderProtocolRow}
        />
      </div>,
    );

    const gridElement = screen.getByTestId('protocol-grid').element();
    const scrollContainer = findScrollContainer(gridElement);

    // Invalid targets are no-ops
    gridRef.current?.scrollToIndex(-1);
    gridRef.current?.scrollToIndex(100);
    gridRef.current?.scrollToIndex(1.5);
    gridRef.current?.scrollToIndex(Number.NaN);
    gridRef.current?.scrollToKey('non-existent-key');
    expect(scrollContainer.scrollTop).toBe(0);

    // scrollToKey scrolls a non-selectable row at the bottom into view
    gridRef.current?.scrollToKey('life-final');
    const finalRow = screen.getByRole('row', { name: /final-lifecycle-row/ });
    await expect.element(finalRow).toBeVisible();
    await expect.poll(() => isRowFullyVisible({ row: finalRow.element(), gridElement })).toBe(true);

    // scrollToIndex scrolls back to a row near the top without hiding it under the sticky header
    gridRef.current?.scrollToIndex(5);
    const row5 = screen.getByRole('row', { name: /event-5\b/ });
    await expect.element(row5).toBeVisible();
    await expect.poll(() => isRowFullyVisible({ row: row5.element(), gridElement })).toBe(true);
  });

  it('scopes active-descendant IDs per grid instance and handles special characters in row keys', async () => {
    const specialKey = 'ns:/chat id=1&2#frag';
    const rows = [createPacketRow({ id: specialKey, event: 'special' })];

    const screen = await render(
      <div style={{ height: 300, width: 560, display: 'flex', flexDirection: 'column' }}>
        <DataGrid
          rows={rows}
          columns={PROTOCOL_COLUMNS}
          getRowKey={(row) => row.id}
          selectedRowKey={specialKey}
          headerHeight={32}
          rowHeight={25}
          aria-label="First Grid"
          data-testid="grid-a"
          renderRow={renderProtocolRow}
        />
        <DataGrid
          rows={rows}
          columns={PROTOCOL_COLUMNS}
          getRowKey={(row) => row.id}
          selectedRowKey={specialKey}
          headerHeight={32}
          rowHeight={25}
          aria-label="Second Grid"
          data-testid="grid-b"
          renderRow={renderProtocolRow}
        />
      </div>,
    );

    const gridA = screen.getByTestId('grid-a').element();
    const gridB = screen.getByTestId('grid-b').element();
    const activeIdA = gridA.getAttribute('aria-activedescendant');
    const activeIdB = gridB.getAttribute('aria-activedescendant');

    expect(activeIdA).toBeTruthy();
    expect(activeIdB).toBeTruthy();
    expect(activeIdA).not.toBe(activeIdB);

    const targetA = activeIdA ? document.getElementById(activeIdA) : null;
    const targetB = activeIdB ? document.getElementById(activeIdB) : null;
    expect(targetA).not.toBeNull();
    expect(targetB).not.toBeNull();
    expect(gridA.contains(targetA)).toBe(true);
    expect(gridB.contains(targetB)).toBe(true);
  });

  it('composes DataGridRow with Radix ContextMenuTrigger asChild without leaking data-state', async () => {
    const onMenuAction = vi.fn();
    const rows = [
      createPacketRow({ id: 'pkt-1', event: 'active-packet' }),
      createPacketRow({ id: 'pkt-2', event: 'other-packet' }),
    ];

    const screen = await render(
      <div style={{ height: 240, width: 560 }}>
        <DataGrid
          rows={rows}
          columns={PROTOCOL_COLUMNS}
          getRowKey={(row) => row.id}
          selectedRowKey="pkt-1"
          headerHeight={32}
          rowHeight={25}
          aria-label="Context Menu Grid"
          data-testid="ctx-grid"
          renderRow={(row) => (
            <ContextMenu>
              <ContextMenuTrigger asChild>
                <DataGridRow className="cursor-pointer">
                  <DataGridCell columnId="event">
                    {row.type === 'packet' ? row.event : row.label}
                  </DataGridCell>
                  <DataGridCell columnId="namespace">{row.namespace}</DataGridCell>
                  <DataGridCell columnId="data">
                    {row.type === 'packet' ? row.data : row.summary}
                  </DataGridCell>
                </DataGridRow>
              </ContextMenuTrigger>
              <ContextMenuContent>
                <ContextMenuItem
                  onSelect={() => {
                    onMenuAction(row.id);
                  }}
                >
                  Inspect Packet
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          )}
        />
      </div>,
    );

    const selectedRow = screen.getByRole('row', { name: /active-packet/ });
    const unselectedRow = screen.getByRole('row', { name: /other-packet/ });
    const selectedElement = selectedRow.element();
    const unselectedElement = unselectedRow.element();

    expect(selectedElement.getAttribute('data-state')).toBe('selected');
    expect(unselectedElement.hasAttribute('data-state')).toBe(false);

    await unselectedRow.click({ button: 'right' });
    const menuItem = screen.getByRole('menuitem', { name: 'Inspect Packet' });
    await expect.element(menuItem).toBeVisible();
    expect(unselectedElement.hasAttribute('data-state')).toBe(false);
    expect(selectedElement.getAttribute('data-state')).toBe('selected');

    await menuItem.click();
    expect(onMenuAction).toHaveBeenCalledWith('pkt-2');
  });

  it('throws a clear error when DataGridRow is rendered outside DataGrid', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await expect(
        render(
          <table>
            <tbody>
              <DataGridRow />
            </tbody>
          </table>,
        ),
      ).rejects.toThrow('DataGridRow must be rendered within DataGrid renderRow');
    } finally {
      consoleError.mockRestore();
    }
  });

  it('throws a clear error when DataGridCell uses an unknown columnId', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await expect(
        render(
          <div style={{ height: 200, width: 400 }}>
            <DataGrid
              rows={[{ id: '1' }]}
              columns={[{ id: 'known', header: 'Known' }]}
              getRowKey={(row) => row.id}
              headerHeight={32}
              rowHeight={25}
              aria-label="Invalid Cell Grid"
              renderRow={() => (
                <DataGridRow>
                  <DataGridCell columnId="unknown">bad</DataGridCell>
                </DataGridRow>
              )}
            />
          </div>,
        ),
      ).rejects.toThrow('columnId "unknown"');
    } finally {
      consoleError.mockRestore();
    }
  });
});

function createPacketRow(
  overrides: Partial<Extract<ProtocolRow, { type: 'packet' }>> = {},
): ProtocolRow {
  return {
    type: 'packet',
    id: 'pkt-default',
    event: 'message',
    namespace: '/',
    data: '{}',
    ...overrides,
  };
}

function createLifecycleRow(
  overrides: Partial<Extract<ProtocolRow, { type: 'lifecycle' }>> = {},
): ProtocolRow {
  return {
    type: 'lifecycle',
    id: 'life-default',
    label: 'Lifecycle',
    namespace: '/',
    summary: 'details',
    ...overrides,
  };
}

function renderProtocolRow(row: ProtocolRow) {
  if (row.type === 'lifecycle') {
    return (
      <DataGridRow className="text-muted-foreground hover:bg-transparent">
        <DataGridCell columnId="event">{row.label}</DataGridCell>
        <DataGridCell columnId="namespace">{row.namespace}</DataGridCell>
        <DataGridCell columnId="data" className="truncate">
          {row.summary}
        </DataGridCell>
      </DataGridRow>
    );
  }

  return (
    <DataGridRow className="cursor-pointer">
      <DataGridCell columnId="event">{row.event}</DataGridCell>
      <DataGridCell columnId="namespace">{row.namespace}</DataGridCell>
      <DataGridCell columnId="data" className="truncate">
        {row.data}
      </DataGridCell>
    </DataGridRow>
  );
}

function ControlledProtocolGrid({
  rows,
  onSelectRow,
}: {
  rows: ReadonlyArray<ProtocolRow>;
  onSelectRow: DataGridProps<ProtocolRow>['onSelectRow'];
}) {
  const [selectedRowKey, setSelectedRowKey] = useState<string | undefined>(undefined);

  return (
    <div style={{ height: 260, width: 560 }}>
      <DataGrid
        rows={rows}
        columns={PROTOCOL_COLUMNS}
        getRowKey={(row) => row.id}
        isRowSelectable={(row) => row.type === 'packet'}
        selectedRowKey={selectedRowKey}
        onSelectRow={(selection) => {
          setSelectedRowKey(selection.key);
          onSelectRow?.(selection);
        }}
        headerHeight={32}
        rowHeight={25}
        aria-label="Captured Packets"
        data-testid="protocol-grid"
        renderRow={renderProtocolRow}
      />
    </div>
  );
}

function getVisibleBodyRows(gridElement: Element): Array<Element> {
  return Array.from(gridElement.querySelectorAll('tbody tr:not([aria-hidden="true"])'));
}

function findScrollContainer(gridElement: Element): HTMLElement {
  let current = gridElement.parentElement;
  while (current) {
    const style = window.getComputedStyle(current);
    const isScrollableY =
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      current.scrollHeight > current.clientHeight;
    if (isScrollableY) {
      return current;
    }
    current = current.parentElement;
  }
  throw new Error('Could not find scrollable container for DataGrid');
}

function isRowFullyVisible({ row, gridElement }: { row: Element; gridElement: Element }): boolean {
  const viewportRect = findScrollContainer(gridElement).getBoundingClientRect();
  const headerElement = gridElement.querySelector('thead th') ?? gridElement.querySelector('thead');
  const headerRect = headerElement?.getBoundingClientRect();
  const topBound = Math.max(viewportRect.top, headerRect?.bottom ?? viewportRect.top);
  const rowRect = row.getBoundingClientRect();
  return rowRect.top >= topBound - 1 && rowRect.bottom <= viewportRect.bottom + 1;
}
