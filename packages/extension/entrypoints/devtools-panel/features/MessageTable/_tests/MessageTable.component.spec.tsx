import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import type { SocketDetails, SocketMessage } from '@/domain/socket';
import { MessageTable, type MessageTableProps } from '../MessageTable';

const TABLE_TIME_REGEX = /\d{2}:\d{2}:\d{2}\.\d{3}/;

describe('MessageTable', () => {
  it('renders messages with direction, custom badge, timestamps, and ARIA grid semantics', async () => {
    const messages: Array<SocketMessage> = [
      createMessage({
        id: 'msg-1',
        payload: 'hello server',
        endpoints: { source: 'client', destination: 'server' },
      }),
      createMessage({
        id: 'msg-2',
        payload: 'hello client',
        endpoints: { source: 'server', destination: 'client' },
      }),
      createMessage({
        id: 'msg-3',
        payload: 'injected payload',
        endpoints: { source: 'chrome_extension', destination: 'server' },
      }),
    ];

    const screen = await renderMessageTable({ messages });

    const grid = screen.getByTestId('message-table');
    await expect.element(grid).toHaveAttribute('role', 'grid');
    await expect.element(grid).toHaveAttribute('aria-label', 'Captured Messages');
    await expect.element(grid).toHaveAttribute('aria-multiselectable', 'false');
    await expect.element(grid).toHaveAttribute('aria-colcount', '2');
    await expect.element(grid).toHaveAttribute('aria-rowcount', '4');
    await expect.element(grid).toHaveAttribute('tabindex', '0');

    const headers = grid.getByRole('columnheader');
    await expect.element(headers.nth(0)).toHaveTextContent('Data');
    await expect.element(headers.nth(0)).toHaveAttribute('aria-colindex', '1');
    await expect.element(headers.nth(1)).toHaveTextContent('Time');
    await expect.element(headers.nth(1)).toHaveAttribute('aria-colindex', '2');

    const rows = getVisibleBodyRows(grid.element());
    expect(rows).toHaveLength(3);

    expect(rows[0]?.getAttribute('aria-rowindex')).toBe('2');
    expect(rows[0]?.getAttribute('aria-selected')).toBe('false');
    expect(rows[1]?.getAttribute('aria-rowindex')).toBe('3');
    expect(rows[2]?.getAttribute('aria-rowindex')).toBe('4');

    const firstRow = screen.getByRole('row', { name: /hello server/ });
    await expect.element(firstRow.getByRole('img', { name: 'outgoing' })).toBeVisible();
    await expect
      .element(firstRow.getByRole('gridcell').nth(0))
      .toHaveAttribute('aria-colindex', '1');
    await expect
      .element(firstRow.getByRole('gridcell').nth(1))
      .toHaveAttribute('aria-colindex', '2');
    await expect
      .element(firstRow.getByRole('gridcell').nth(1))
      .toMatchTextContent(TABLE_TIME_REGEX);

    const secondRow = screen.getByRole('row', { name: /hello client/ });
    await expect.element(secondRow.getByRole('img', { name: 'incoming' })).toBeVisible();

    const customRow = screen.getByRole('row', { name: /injected payload/ });
    await expect.element(customRow.getByText('Custom')).toBeVisible();
    await expect.element(firstRow.getByText('Custom')).not.toBeInTheDocument();
  });

  it('renders a non-selectable close row for closed sockets', async () => {
    const messages = [createMessage({ id: 'msg-1', payload: 'ping' })];
    const screen = await renderMessageTable({
      socket: createClosedSocket(),
      messages,
    });

    const grid = screen.getByTestId('message-table');
    await expect.element(grid).toHaveAttribute('aria-rowcount', '3');

    const closeRow = screen.getByTestId('message-table-close-row');
    await expect.element(closeRow).toBeVisible();
    await expect.element(closeRow).toHaveAttribute('role', 'row');
    await expect.element(closeRow).toHaveAttribute('aria-rowindex', '3');
    await expect.element(closeRow).not.toHaveAttribute('aria-selected');
    await expect
      .element(closeRow.getByRole('gridcell').nth(0))
      .toHaveTextContent('Connection Closed: 1000 Normal Closure — session expired');
    await expect
      .element(closeRow.getByRole('gridcell').nth(1))
      .toMatchTextContent(TABLE_TIME_REGEX);

    await closeRow.click();
    expect(screen.callbacks.onSelectMessage).not.toHaveBeenCalled();
  });

  it('selects rows on click and maintains aria-selected and aria-activedescendant', async () => {
    const messages = [
      createMessage({ id: 'msg-1', payload: 'first' }),
      createMessage({ id: 'msg-2', payload: 'second' }),
    ];
    const screen = await renderMessageTable({ messages, manageSelection: true });

    const grid = screen.getByTestId('message-table');
    await expect.element(grid).not.toHaveAttribute('aria-activedescendant');

    const firstRow = screen.getByRole('row', { name: /first/ });
    const secondRow = screen.getByRole('row', { name: /second/ });

    await secondRow.click();
    expect(screen.callbacks.onSelectMessage).toHaveBeenCalledWith('msg-2');
    await expect.element(secondRow).toHaveAttribute('aria-selected', 'true');
    await expect.element(firstRow).toHaveAttribute('aria-selected', 'false');

    const activeId = grid.element().getAttribute('aria-activedescendant');
    expect(activeId).toBeTruthy();
    const activeElement = activeId ? document.getElementById(activeId) : null;
    expect(activeElement).not.toBeNull();
    expect(secondRow.element().contains(activeElement)).toBe(true);
  });

  it('navigates selectable rows with ArrowDown and ArrowUp and skips the close row', async () => {
    const messages = [
      createMessage({ id: 'msg-1', payload: 'first' }),
      createMessage({ id: 'msg-2', payload: 'second' }),
    ];
    const screen = await renderMessageTable({
      socket: createClosedSocket(),
      messages,
      manageSelection: true,
    });

    const grid = screen.getByTestId('message-table');
    const firstRow = screen.getByRole('row', { name: /first/ });
    const secondRow = screen.getByRole('row', { name: /second/ });

    (grid.element() as HTMLElement).focus();

    // ArrowUp with no selection leaves selection unset
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.callbacks.onSelectMessage).not.toHaveBeenCalled();

    // ArrowDown with no selection selects the first message
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(firstRow).toHaveAttribute('aria-selected', 'true');

    // ArrowDown moves to the second message
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(secondRow).toHaveAttribute('aria-selected', 'true');

    // ArrowDown at the last message does not select the close row
    await userEvent.keyboard('{ArrowDown}');
    await expect.element(secondRow).toHaveAttribute('aria-selected', 'true');
    expect(screen.callbacks.onSelectMessage).toHaveBeenCalledTimes(2);

    // ArrowUp moves back to the first message and stops at the top
    await userEvent.keyboard('{ArrowUp}');
    await expect.element(firstRow).toHaveAttribute('aria-selected', 'true');

    await userEvent.keyboard('{ArrowUp}');
    await expect.element(firstRow).toHaveAttribute('aria-selected', 'true');
    expect(screen.callbacks.onSelectMessage).toHaveBeenCalledTimes(3);
  });

  it('virtualizes large lists and omits aria-activedescendant when the selected row scrolls out of view', async () => {
    const messages = Array.from({ length: 120 }, (_, index) =>
      createMessage({ id: `msg-${index}`, payload: `message-${index}` }),
    );
    const screen = await renderMessageTable({
      messages,
      selectedMessageId: 'msg-0',
      containerHeight: 240,
    });

    const grid = screen.getByTestId('message-table');
    await expect.element(grid).toHaveAttribute('aria-rowcount', '121');

    const initialVisibleRows = getVisibleBodyRows(grid.element());
    expect(initialVisibleRows.length).toBeGreaterThan(0);
    expect(initialVisibleRows.length).toBeLessThan(messages.length);

    const spacerRows = grid.element().querySelectorAll('tbody tr[aria-hidden="true"]');
    expect(spacerRows.length).toBeGreaterThan(0);
    for (const spacer of spacerRows) {
      expect(spacer.getAttribute('role')).toBe('presentation');
    }

    await expect.element(grid).toHaveAttribute('aria-activedescendant');

    const scrollContainer = findScrollContainer(grid.element());
    scrollContainer.scrollTop = 2000;
    scrollContainer.dispatchEvent(new Event('scroll'));

    await expect.element(screen.getByText('message-0', { exact: true })).not.toBeInTheDocument();
    await expect.element(grid).not.toHaveAttribute('aria-activedescendant');

    const scrolledRows = getVisibleBodyRows(grid.element());
    expect(scrolledRows.length).toBeGreaterThan(0);
    expect(scrolledRows.length).toBeLessThan(messages.length);
  });

  it('scrolls an off-screen custom message into view and invokes onCustomMessageSeen', async () => {
    const messages = Array.from({ length: 120 }, (_, index) =>
      createMessage({
        id: `msg-${index}`,
        payload: `message-${index}`,
        endpoints:
          index === 119
            ? { source: 'chrome_extension', destination: 'server' }
            : { source: 'client', destination: 'server' },
      }),
    );

    const screen = await renderMessageTable({
      messages,
      containerHeight: 240,
    });

    await expect.element(screen.getByText('message-119', { exact: true })).not.toBeInTheDocument();

    await screen.rerenderWith({ unseenCustomMessageId: 'msg-119' });

    expect(screen.callbacks.onCustomMessageSeen).toHaveBeenCalledTimes(1);
    await expect.element(screen.getByText('message-119', { exact: true })).toBeVisible();
  });

  it('filters messages by direction and search text while preserving close row search rules', async () => {
    const messages = [
      createMessage({
        id: 'msg-1',
        payload: 'ping request',
        endpoints: { source: 'client', destination: 'server' },
      }),
      createMessage({
        id: 'msg-2',
        payload: 'pong response',
        endpoints: { source: 'server', destination: 'client' },
      }),
    ];

    const screen = await renderMessageTable({
      socket: createClosedSocket(),
      messages,
    });

    const grid = screen.getByTestId('message-table');
    expect(getVisibleBodyRows(grid.element())).toHaveLength(3);

    // Direction filter hides non-matching messages but keeps the close row
    await screen.getByRole('combobox', { name: 'Filter messages' }).click();
    await screen.getByRole('option', { name: 'Sent' }).click();

    expect(screen.callbacks.onFilterChange).toHaveBeenCalledTimes(1);
    await expect.element(screen.getByText('ping request')).toBeVisible();
    await expect.element(screen.getByText('pong response')).not.toBeInTheDocument();
    await expect.element(screen.getByTestId('message-table-close-row')).toBeVisible();

    await screen.getByRole('combobox', { name: 'Filter messages' }).click();
    await screen.getByRole('option', { name: 'All' }).click();

    // Search filters case-insensitively and matches close row text
    const searchInput = screen.getByRole('searchbox', { name: 'Search Messages' });
    await searchInput.fill('PONG');
    expect(screen.callbacks.onSearchChange).toHaveBeenCalled();
    await expect.element(screen.getByText('pong response')).toBeVisible();
    await expect.element(screen.getByText('ping request')).not.toBeInTheDocument();
    await expect.element(screen.getByTestId('message-table-close-row')).not.toBeInTheDocument();

    await searchInput.fill('expired');
    await expect.element(screen.getByTestId('message-table-close-row')).toBeVisible();
    await expect.element(screen.getByText('pong response')).not.toBeInTheDocument();
  });

  it('invokes toolbar callbacks for clearing messages and toggling pause', async () => {
    const screen = await renderMessageTable({
      socket: createOpenSocket({ isPaused: false }),
      messages: [createMessage({ id: 'msg-1', payload: 'ping' })],
    });

    await screen.getByRole('button', { name: 'Clear messages from table' }).click();
    expect(screen.callbacks.onClearMessages).toHaveBeenCalledTimes(1);

    await screen.getByRole('button', { name: 'Block non-custom messages' }).click();
    expect(screen.callbacks.onTogglePause).toHaveBeenCalledTimes(1);

    await screen.rerenderWith({ socket: createOpenSocket({ isPaused: true }) });
    await screen.getByRole('button', { name: 'Allow non-custom messages' }).click();
    expect(screen.callbacks.onTogglePause).toHaveBeenCalledTimes(2);
  });

  it('opens the row context menu to copy to composer and preserves selected state', async () => {
    const targetMessage = createMessage({ id: 'msg-1', payload: 'copy me' });
    const screen = await renderMessageTable({
      messages: [targetMessage],
      selectedMessageId: targetMessage.id,
    });

    const row = screen.getByRole('row', { name: /copy me/ });
    await expect.element(row).toHaveAttribute('aria-selected', 'true');

    await row.click({ button: 'right' });

    const copyToClipboardItem = screen.getByRole('menuitem', { name: 'Copy to Clipboard' });
    const copyToComposerItem = screen.getByRole('menuitem', { name: 'Copy to Message Composer' });
    await expect.element(copyToClipboardItem).toBeVisible();
    await expect.element(copyToComposerItem).toBeVisible();

    await copyToComposerItem.click();
    expect(screen.callbacks.onCopyToComposer).toHaveBeenCalledWith(targetMessage);
    await expect.element(row).toHaveAttribute('aria-selected', 'true');
  });
});

type RenderMessageTableOptions = Partial<MessageTableProps> & {
  containerHeight?: number;
  manageSelection?: boolean;
};

type MessageTableCallbacks = {
  onSelectMessage: ReturnType<typeof vi.fn<MessageTableProps['onSelectMessage']>>;
  onFilterChange: ReturnType<typeof vi.fn<MessageTableProps['onFilterChange']>>;
  onSearchChange: ReturnType<typeof vi.fn<MessageTableProps['onSearchChange']>>;
  onClearMessages: ReturnType<typeof vi.fn<MessageTableProps['onClearMessages']>>;
  onTogglePause: ReturnType<typeof vi.fn<MessageTableProps['onTogglePause']>>;
  onCopyToComposer: ReturnType<typeof vi.fn<MessageTableProps['onCopyToComposer']>>;
  onCustomMessageSeen: ReturnType<typeof vi.fn<MessageTableProps['onCustomMessageSeen']>>;
};

function createOpenSocket(
  overrides?: Partial<Extract<SocketDetails, { status: 'OPEN' }>>,
): SocketDetails {
  return {
    id: 'socket-1',
    url: 'wss://example.com/ws',
    status: 'OPEN',
    isPaused: false,
    ...overrides,
  };
}

function createClosedSocket(
  overrides?: Partial<Extract<SocketDetails, { status: 'CLOSED' }>>,
): SocketDetails {
  return {
    id: 'socket-1',
    url: 'wss://example.com/ws',
    status: 'CLOSED',
    isPaused: false,
    closeDetails: {
      code: 1000,
      reason: 'session expired',
      wasClean: true,
      timestampISO: '2026-01-01T12:00:05.000Z',
    },
    ...overrides,
  };
}

function createMessage(overrides?: Partial<SocketMessage>): SocketMessage {
  return {
    id: 'msg-default',
    timestampISO: '2026-01-01T12:00:00.123Z',
    endpoints: { source: 'client', destination: 'server' },
    payload: 'default payload',
    ...overrides,
  };
}

function ControlledMessageTable({
  initialSelectedMessageId,
  tableProps,
}: {
  initialSelectedMessageId?: string;
  tableProps: MessageTableProps;
}) {
  const [selectedMessageId, setSelectedMessageId] = useState<string | undefined>(
    initialSelectedMessageId,
  );

  return (
    <MessageTable
      {...tableProps}
      selectedMessageId={selectedMessageId}
      onSelectMessage={(messageId) => {
        setSelectedMessageId(messageId);
        tableProps.onSelectMessage(messageId);
      }}
    />
  );
}

async function renderMessageTable(options: RenderMessageTableOptions = {}) {
  const { containerHeight = 320, manageSelection = false, ...propOverrides } = options;

  const callbacks: MessageTableCallbacks = {
    onSelectMessage: vi.fn(),
    onFilterChange: vi.fn(),
    onSearchChange: vi.fn(),
    onClearMessages: vi.fn(),
    onTogglePause: vi.fn(),
    onCopyToComposer: vi.fn(),
    onCustomMessageSeen: vi.fn(),
  };

  let currentProps: MessageTableProps = {
    socket: createOpenSocket(),
    messages: [],
    ...callbacks,
    ...propOverrides,
  };

  const buildElement = (props: MessageTableProps) => (
    <div style={{ height: containerHeight, width: 640 }}>
      {manageSelection ? (
        <ControlledMessageTable
          initialSelectedMessageId={props.selectedMessageId}
          tableProps={props}
        />
      ) : (
        <MessageTable {...props} />
      )}
    </div>
  );

  const result = await render(buildElement(currentProps));

  const rerenderWith = async (nextOverrides: Partial<MessageTableProps>) => {
    currentProps = { ...currentProps, ...nextOverrides };
    await result.rerender(buildElement(currentProps));
  };

  return {
    ...result,
    callbacks,
    rerenderWith,
  };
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
  throw new Error('Could not find scrollable container for MessageTable');
}
