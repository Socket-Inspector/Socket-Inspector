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

  it('renders a non-selectable close row for closed sockets and preserves selection when clicked', async () => {
    const messages = [createMessage({ id: 'msg-1', payload: 'ping' })];
    const screen = await renderMessageTable({
      socket: createClosedSocket(),
      messages,
      manageSelection: true,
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

    const firstRow = screen.getByRole('row', { name: /ping/ });
    await firstRow.click();
    expect(screen.callbacks.onSelectMessage).toHaveBeenCalledTimes(1);
    await expect.element(firstRow).toHaveAttribute('aria-selected', 'true');
    await expect.element(firstRow).toHaveAttribute('data-state', 'selected');

    await closeRow.click();
    expect(screen.callbacks.onSelectMessage).toHaveBeenCalledTimes(1);
    await expect.element(firstRow).toHaveAttribute('aria-selected', 'true');
    await expect.element(firstRow).toHaveAttribute('data-state', 'selected');
    await expect.element(closeRow).not.toHaveAttribute('aria-selected');
    await expect.element(closeRow).not.toHaveAttribute('data-state');
    await expectActiveDescendantInSelectedRow(grid.element());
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

  it('virtualizes large lists and toggles aria-activedescendant as the selected row scrolls out of and back into view', async () => {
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

    // Any non-data rows used for virtualization padding must be hidden from assistive tech
    for (const tr of grid.element().querySelectorAll('tbody tr')) {
      if (tr.getAttribute('aria-hidden') === 'true') {
        expect(['presentation', 'none']).toContain(tr.getAttribute('role'));
      } else {
        expect(tr.getAttribute('role')).toBe('row');
      }
    }

    await expectActiveDescendantInSelectedRow(grid.element());

    const scrollContainer = findScrollContainer(grid.element());
    scrollContainer.scrollTop = 2000;
    scrollContainer.dispatchEvent(new Event('scroll'));

    await expect.element(screen.getByText('message-0', { exact: true })).not.toBeInTheDocument();
    await expect.element(grid).not.toHaveAttribute('aria-activedescendant');

    const scrolledRows = getVisibleBodyRows(grid.element());
    expect(scrolledRows.length).toBeGreaterThan(0);
    expect(scrolledRows.length).toBeLessThan(messages.length);

    scrollContainer.scrollTop = 0;
    scrollContainer.dispatchEvent(new Event('scroll'));

    await expect
      .element(screen.getByRole('row', { name: /message-0\b/ }))
      .toHaveAttribute('aria-selected', 'true');
    await expectActiveDescendantInSelectedRow(grid.element());
  });

  it('scrolls a newly arrived off-screen custom message into view and invokes onCustomMessageSeen', async () => {
    const initialMessages = Array.from({ length: 119 }, (_, index) =>
      createMessage({
        id: `msg-${index}`,
        payload: `message-${index}`,
      }),
    );
    const customMessage = createMessage({
      id: 'msg-119',
      payload: 'message-119',
      endpoints: { source: 'chrome_extension', destination: 'server' },
    });

    const screen = await renderMessageTable({
      messages: initialMessages,
      containerHeight: 240,
    });

    const gridElement = screen.getByTestId('message-table').element();

    await screen.rerenderWith({
      messages: [...initialMessages, customMessage],
      unseenCustomMessageId: customMessage.id,
    });

    expect(screen.callbacks.onCustomMessageSeen).toHaveBeenCalledTimes(1);
    await screen.rerenderWith({ unseenCustomMessageId: undefined });

    const customRow = screen.getByRole('row', { name: /message-119\b/ });
    await expect.element(customRow).toBeVisible();
    await expect
      .poll(() => isRowFullyVisible({ row: customRow.element(), gridElement }))
      .toBe(true);
    expect(screen.callbacks.onCustomMessageSeen).toHaveBeenCalledTimes(1);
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
    await expect.element(row).toHaveAttribute('data-state', 'selected');
    // Radix hides the rest of the page from the accessibility tree while the menu is open,
    // so keep a direct element reference instead of re-querying by role
    const rowElement = row.element();
    const selectedBackground = getComputedStyle(rowElement).backgroundColor;

    await row.click({ button: 'right' });

    const copyToClipboardItem = screen.getByRole('menuitem', { name: 'Copy to Clipboard' });
    const copyToComposerItem = screen.getByRole('menuitem', { name: 'Copy to Message Composer' });
    await expect.element(copyToClipboardItem).toBeVisible();
    await expect.element(copyToComposerItem).toBeVisible();

    // the open context menu must not overwrite the row's selected state or styling
    expect(rowElement.getAttribute('data-state')).toBe('selected');
    expect(getComputedStyle(rowElement).backgroundColor).toBe(selectedBackground);

    await copyToComposerItem.click();
    expect(screen.callbacks.onCopyToComposer).toHaveBeenCalledWith(targetMessage);
    await expect.element(row).toHaveAttribute('aria-selected', 'true');
    await expect.element(row).toHaveAttribute('data-state', 'selected');
  });

  it('exposes header and body rowgroups with a header row at aria-rowindex 1', async () => {
    const screen = await renderMessageTable({
      socket: createClosedSocket(),
      messages: [createMessage({ id: 'msg-1', payload: 'ping' })],
    });

    const gridElement = screen.getByTestId('message-table').element();
    const thead = gridElement.querySelector('thead');
    const tbody = gridElement.querySelector('tbody');
    expect(thead?.getAttribute('role')).toBe('rowgroup');
    expect(tbody?.getAttribute('role')).toBe('rowgroup');

    const headerRow = thead?.querySelector('tr');
    expect(headerRow?.getAttribute('role')).toBe('row');
    expect(headerRow?.getAttribute('aria-rowindex')).toBe('1');

    // every rendered body row (message and close) has exactly one gridcell per column
    const bodyRows = getVisibleBodyRows(gridElement);
    expect(bodyRows).toHaveLength(2);
    for (const row of bodyRows) {
      expect(row.getAttribute('role')).toBe('row');
      const cells = row.querySelectorAll('[role="gridcell"]');
      expect(cells).toHaveLength(2);
      expect(cells[0]?.getAttribute('aria-colindex')).toBe('1');
      expect(cells[1]?.getAttribute('aria-colindex')).toBe('2');
    }
  });

  it('renders an empty grid without selection when there are no messages', async () => {
    const screen = await renderMessageTable({ messages: [] });

    const grid = screen.getByTestId('message-table');
    await expect.element(grid).toHaveAttribute('aria-rowcount', '1');
    await expect.element(grid).not.toHaveAttribute('aria-activedescendant');
    expect(getVisibleBodyRows(grid.element())).toHaveLength(0);

    (grid.element() as HTMLElement).focus();
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.callbacks.onSelectMessage).not.toHaveBeenCalled();
  });

  it('does not select anything with the keyboard when only the close row is present', async () => {
    const screen = await renderMessageTable({
      socket: createClosedSocket(),
      messages: [],
      manageSelection: true,
    });

    const grid = screen.getByTestId('message-table');
    await expect.element(grid).toHaveAttribute('aria-rowcount', '2');

    const closeRow = screen.getByTestId('message-table-close-row');
    await expect.element(closeRow).toHaveAttribute('aria-rowindex', '2');

    (grid.element() as HTMLElement).focus();
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{ArrowUp}');

    expect(screen.callbacks.onSelectMessage).not.toHaveBeenCalled();
    await expect.element(closeRow).not.toHaveAttribute('aria-selected');
    await expect.element(grid).not.toHaveAttribute('aria-activedescendant');
  });

  it.each([
    {
      description: 'known code without a reason',
      closeDetails: { code: 1006, reason: '' },
      expectedText: 'Connection Closed: 1006 Abnormal Closure',
    },
    {
      description: 'unknown code with a reason',
      closeDetails: { code: 4001, reason: 'kicked' },
      expectedText: 'Connection Closed: 4001 — kicked',
    },
    {
      description: 'unknown code without a reason',
      closeDetails: { code: 4001, reason: '' },
      expectedText: 'Connection Closed: 4001',
    },
  ])('formats the close row text for a $description', async ({ closeDetails, expectedText }) => {
    const screen = await renderMessageTable({
      socket: createClosedSocket({
        closeDetails: {
          ...closeDetails,
          wasClean: false,
          timestampISO: '2026-01-01T12:00:05.000Z',
        },
      }),
      messages: [],
    });

    const dataCell = screen.getByTestId('message-table-close-row').getByRole('gridcell').nth(0);
    await expect.element(dataCell).toBeVisible();
    expect(dataCell.element().textContent?.trim()).toBe(expectedText);
  });

  it('updates rows and aria-rowcount as messages arrive and the socket closes', async () => {
    const screen = await renderMessageTable({
      messages: [createMessage({ id: 'msg-1', payload: 'first' })],
    });

    const grid = screen.getByTestId('message-table');
    await expect.element(grid).toHaveAttribute('aria-rowcount', '2');
    await expect.element(screen.getByTestId('message-table-close-row')).not.toBeInTheDocument();

    const nextMessages = [
      createMessage({ id: 'msg-1', payload: 'first' }),
      createMessage({ id: 'msg-2', payload: 'second' }),
    ];
    await screen.rerenderWith({ messages: nextMessages });
    await expect.element(grid).toHaveAttribute('aria-rowcount', '3');
    await expect
      .element(screen.getByRole('row', { name: /second/ }))
      .toHaveAttribute('aria-rowindex', '3');

    await screen.rerenderWith({ socket: createClosedSocket() });
    await expect.element(grid).toHaveAttribute('aria-rowcount', '4');
    const closeRow = screen.getByTestId('message-table-close-row');
    await expect.element(closeRow).toHaveAttribute('aria-rowindex', '4');

    // the close row is always rendered after every message row
    const rows = getVisibleBodyRows(grid.element());
    expect(rows.at(-1)).toBe(closeRow.element());

    await screen.rerenderWith({ messages: [] });
    await expect.element(grid).toHaveAttribute('aria-rowcount', '2');
    expect(getVisibleBodyRows(grid.element())).toEqual([closeRow.element()]);
  });

  it('filters messages by destination including custom messages to client or server and keeps the close row', async () => {
    const screen = await renderMessageTable({
      socket: createClosedSocket(),
      messages: [
        createMessage({
          id: 'msg-1',
          payload: 'from client',
          endpoints: { source: 'client', destination: 'server' },
        }),
        createMessage({
          id: 'msg-2',
          payload: 'from server',
          endpoints: { source: 'server', destination: 'client' },
        }),
        createMessage({
          id: 'msg-3',
          payload: 'custom to server',
          endpoints: { source: 'chrome_extension', destination: 'server' },
        }),
        createMessage({
          id: 'msg-4',
          payload: 'custom to client',
          endpoints: { source: 'chrome_extension', destination: 'client' },
        }),
      ],
    });

    const grid = screen.getByTestId('message-table');

    const customToClientRow = screen.getByRole('row', { name: /custom to client/ });
    await expect.element(customToClientRow.getByRole('img', { name: 'incoming' })).toBeVisible();
    await expect.element(customToClientRow.getByText('Custom')).toBeVisible();

    await selectDirectionFilter(screen, 'Received');
    await expect.element(screen.getByText('from server')).toBeVisible();
    await expect.element(screen.getByText('custom to client')).toBeVisible();
    await expect.element(screen.getByText('from client')).not.toBeInTheDocument();
    await expect.element(screen.getByText('custom to server')).not.toBeInTheDocument();
    await expect.element(screen.getByTestId('message-table-close-row')).toBeVisible();
    await expect.element(grid).toHaveAttribute('aria-rowcount', '4');

    await selectDirectionFilter(screen, 'Sent');
    await expect.element(screen.getByText('from client')).toBeVisible();
    await expect.element(screen.getByText('custom to server')).toBeVisible();
    await expect.element(screen.getByText('from server')).not.toBeInTheDocument();
    await expect.element(screen.getByText('custom to client')).not.toBeInTheDocument();
    await expect.element(grid).toHaveAttribute('aria-rowcount', '4');

    // aria-rowindex reflects the filtered position, not the unfiltered message index
    await expect
      .element(screen.getByRole('row', { name: /custom to server/ }))
      .toHaveAttribute('aria-rowindex', '3');
    await expect
      .element(screen.getByTestId('message-table-close-row'))
      .toHaveAttribute('aria-rowindex', '4');
  });

  it('treats search text literally and renders an empty grid when nothing matches', async () => {
    const screen = await renderMessageTable({
      socket: createClosedSocket(),
      messages: [
        createMessage({ id: 'msg-1', payload: '{"items":[1,2]}' }),
        createMessage({ id: 'msg-2', payload: 'items 12' }),
      ],
    });

    const grid = screen.getByTestId('message-table');
    const searchInput = screen.getByRole('searchbox', { name: 'Search Messages' });

    await searchInput.fill('[1,');
    await expect.element(screen.getByText('{"items":[1,2]}')).toBeVisible();
    await expect.element(screen.getByText('items 12')).not.toBeInTheDocument();
    await expect.element(grid).toHaveAttribute('aria-rowcount', '2');

    await searchInput.fill('no such text');
    await expect.element(grid).toHaveAttribute('aria-rowcount', '1');
    expect(getVisibleBodyRows(grid.element())).toHaveLength(0);
  });

  it('navigates with the keyboard only among messages that pass the active filters', async () => {
    const screen = await renderMessageTable({
      messages: [
        createMessage({
          id: 'msg-1',
          payload: 'sent-a',
          endpoints: { source: 'client', destination: 'server' },
        }),
        createMessage({
          id: 'msg-2',
          payload: 'received-b',
          endpoints: { source: 'server', destination: 'client' },
        }),
        createMessage({
          id: 'msg-3',
          payload: 'sent-c',
          endpoints: { source: 'client', destination: 'server' },
        }),
      ],
      manageSelection: true,
    });

    await selectDirectionFilter(screen, 'Sent');

    const grid = screen.getByTestId('message-table');
    (grid.element() as HTMLElement).focus();

    await userEvent.keyboard('{ArrowDown}');
    expect(screen.callbacks.onSelectMessage).toHaveBeenLastCalledWith('msg-1');

    await userEvent.keyboard('{ArrowDown}');
    expect(screen.callbacks.onSelectMessage).toHaveBeenLastCalledWith('msg-3');
    await expect
      .element(screen.getByRole('row', { name: /sent-c/ }))
      .toHaveAttribute('aria-selected', 'true');

    await userEvent.keyboard('{ArrowUp}');
    expect(screen.callbacks.onSelectMessage).toHaveBeenLastCalledWith('msg-1');
    expect(screen.callbacks.onSelectMessage).not.toHaveBeenCalledWith('msg-2');
  });

  it('clears visible selection state while the selected message is filtered out', async () => {
    const screen = await renderMessageTable({
      messages: [
        createMessage({ id: 'msg-1', payload: 'alpha' }),
        createMessage({ id: 'msg-2', payload: 'beta' }),
      ],
      selectedMessageId: 'msg-2',
    });

    const grid = screen.getByTestId('message-table');
    await expect.element(grid).toHaveAttribute('aria-activedescendant');

    const searchInput = screen.getByRole('searchbox', { name: 'Search Messages' });
    await searchInput.fill('alpha');

    await expect.element(screen.getByText('beta')).not.toBeInTheDocument();
    await expect.element(grid).not.toHaveAttribute('aria-activedescendant');
    expect(grid.element().querySelectorAll('tbody tr[aria-selected="true"]')).toHaveLength(0);

    await searchInput.fill('');
    await expect
      .element(screen.getByRole('row', { name: /beta/ }))
      .toHaveAttribute('aria-selected', 'true');
    await expectActiveDescendantInSelectedRow(grid.element());
  });

  it('ignores arrow keys when focus is outside the grid', async () => {
    const screen = await renderMessageTable({
      messages: [
        createMessage({ id: 'msg-1', payload: 'first' }),
        createMessage({ id: 'msg-2', payload: 'second' }),
      ],
    });

    await screen.getByRole('searchbox', { name: 'Search Messages' }).click();
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{ArrowUp}');

    expect(screen.callbacks.onSelectMessage).not.toHaveBeenCalled();
  });

  it('continues keyboard navigation from a row selected by click', async () => {
    const screen = await renderMessageTable({
      messages: [
        createMessage({ id: 'msg-1', payload: 'first' }),
        createMessage({ id: 'msg-2', payload: 'second' }),
        createMessage({ id: 'msg-3', payload: 'third' }),
      ],
      manageSelection: true,
    });

    const grid = screen.getByTestId('message-table');
    await screen.getByRole('row', { name: /second/ }).click();
    expect(document.activeElement).toBe(grid.element());

    await userEvent.keyboard('{ArrowDown}');
    await expect
      .element(screen.getByRole('row', { name: /third/ }))
      .toHaveAttribute('aria-selected', 'true');
    await expectActiveDescendantInSelectedRow(grid.element());
    expect(document.activeElement).toBe(grid.element());
  });

  it('scrolls rows selected with ArrowDown into view at the bottom of the viewport', async () => {
    const messages = Array.from({ length: 120 }, (_, index) =>
      createMessage({ id: `msg-${index}`, payload: `message-${index}` }),
    );
    const screen = await renderMessageTable({
      messages,
      selectedMessageId: 'msg-0',
      manageSelection: true,
      containerHeight: 240,
    });

    const grid = screen.getByTestId('message-table');
    const scrollContainer = findScrollContainer(grid.element());
    (grid.element() as HTMLElement).focus();

    for (let i = 0; i < 15; i++) {
      await userEvent.keyboard('{ArrowDown}');
    }

    expect(screen.callbacks.onSelectMessage).toHaveBeenLastCalledWith('msg-15');
    const row15 = screen.getByRole('row', { name: /message-15\b/ });
    await expect.element(row15).toHaveAttribute('aria-selected', 'true');
    expect(scrollContainer.scrollTop).toBeGreaterThan(0);
    await expect
      .poll(() => isRowFullyVisible({ row: row15.element(), gridElement: grid.element() }))
      .toBe(true);
    await expectActiveDescendantInSelectedRow(grid.element());
    expect(document.activeElement).toBe(grid.element());
  });

  it('scrolls rows selected with ArrowUp into view without hiding them under the header', async () => {
    const HEADER_HEIGHT = 32;
    const ROW_HEIGHT = 25;
    const messages = Array.from({ length: 120 }, (_, index) =>
      createMessage({ id: `msg-${index}`, payload: `message-${index}` }),
    );
    const screen = await renderMessageTable({
      messages,
      selectedMessageId: 'msg-61',
      manageSelection: true,
      containerHeight: 240,
    });

    const grid = screen.getByTestId('message-table');
    const scrollContainer = findScrollContainer(grid.element());

    // Scroll so msg-61 sits directly below the header area and msg-60 is (partially) above it
    scrollContainer.scrollTop = 61 * ROW_HEIGHT;
    scrollContainer.dispatchEvent(new Event('scroll'));
    await expect.element(screen.getByText('message-61', { exact: true })).toBeVisible();

    (grid.element() as HTMLElement).focus();
    await userEvent.keyboard('{ArrowUp}');

    expect(screen.callbacks.onSelectMessage).toHaveBeenLastCalledWith('msg-60');
    const row60 = screen.getByRole('row', { name: /message-60\b/ });
    await expect.element(row60).toHaveAttribute('aria-selected', 'true');
    await expect
      .poll(() => isRowFullyVisible({ row: row60.element(), gridElement: grid.element() }))
      .toBe(true);

    const viewportTop = scrollContainer.getBoundingClientRect().top;
    expect(row60.element().getBoundingClientRect().top - viewportTop).toBeGreaterThanOrEqual(
      HEADER_HEIGHT - 1,
    );
  });

  it('scrolls to an unmounted selected row when navigating with ArrowUp', async () => {
    const messages = Array.from({ length: 120 }, (_, index) =>
      createMessage({ id: `msg-${index}`, payload: `message-${index}` }),
    );
    const screen = await renderMessageTable({
      messages,
      selectedMessageId: 'msg-119',
      manageSelection: true,
      containerHeight: 240,
    });

    const grid = screen.getByTestId('message-table');
    await expect.element(screen.getByText('message-119', { exact: true })).not.toBeInTheDocument();
    await expect.element(grid).not.toHaveAttribute('aria-activedescendant');

    (grid.element() as HTMLElement).focus();
    await userEvent.keyboard('{ArrowUp}');

    expect(screen.callbacks.onSelectMessage).toHaveBeenLastCalledWith('msg-118');
    const row118 = screen.getByRole('row', { name: /message-118\b/ });
    await expect.element(row118).toHaveAttribute('aria-selected', 'true');
    await expect
      .poll(() => isRowFullyVisible({ row: row118.element(), gridElement: grid.element() }))
      .toBe(true);
    await expectActiveDescendantInSelectedRow(grid.element());
  });

  it('scrolls to an unmounted selected row when navigating with ArrowDown', async () => {
    const messages = Array.from({ length: 120 }, (_, index) =>
      createMessage({ id: `msg-${index}`, payload: `message-${index}` }),
    );
    const screen = await renderMessageTable({
      messages,
      selectedMessageId: 'msg-0',
      manageSelection: true,
      containerHeight: 240,
    });

    const grid = screen.getByTestId('message-table');
    const scrollContainer = findScrollContainer(grid.element());
    scrollContainer.scrollTop = scrollContainer.scrollHeight;
    scrollContainer.dispatchEvent(new Event('scroll'));

    await expect.element(screen.getByText('message-0', { exact: true })).not.toBeInTheDocument();
    await expect.element(grid).not.toHaveAttribute('aria-activedescendant');

    (grid.element() as HTMLElement).focus();
    await userEvent.keyboard('{ArrowDown}');

    expect(screen.callbacks.onSelectMessage).toHaveBeenLastCalledWith('msg-1');
    const row1 = screen.getByRole('row', { name: /message-1\b/ });
    await expect.element(row1).toHaveAttribute('aria-selected', 'true');
    await expect
      .poll(() => isRowFullyVisible({ row: row1.element(), gridElement: grid.element() }))
      .toBe(true);
    await expectActiveDescendantInSelectedRow(grid.element());
  });

  it('keeps aria-rowindex aligned with absolute row position after scrolling', async () => {
    const messages = Array.from({ length: 120 }, (_, index) =>
      createMessage({ id: `msg-${index}`, payload: `message-${index}` }),
    );
    const screen = await renderMessageTable({
      socket: createClosedSocket(),
      messages,
      containerHeight: 240,
    });

    const grid = screen.getByTestId('message-table');
    const scrollContainer = findScrollContainer(grid.element());
    scrollContainer.scrollTop = 50 * 25;
    scrollContainer.dispatchEvent(new Event('scroll'));

    await expect.element(screen.getByText('message-0', { exact: true })).not.toBeInTheDocument();
    await expect.element(screen.getByText('message-55', { exact: true })).toBeInTheDocument();

    for (const row of getVisibleBodyRows(grid.element())) {
      const dataCellText = row.querySelector('[role="gridcell"]')?.textContent ?? '';
      const index = Number(/message-(\d+)/.exec(dataCellText)?.[1]);
      expect(row.getAttribute('aria-rowindex')).toBe(String(index + 2));
    }

    scrollContainer.scrollTop = scrollContainer.scrollHeight;
    scrollContainer.dispatchEvent(new Event('scroll'));
    const closeRow = screen.getByTestId('message-table-close-row');
    await expect.element(closeRow).toBeVisible();
    await expect.element(closeRow).toHaveAttribute('aria-rowindex', '122');
  });

  it('renders fixed column widths and row heights without horizontal overflow', async () => {
    const messages = Array.from({ length: 120 }, (_, index) => {
      let payload = `message-${index}`;
      if (index === 1) {
        payload = 'x'.repeat(3000);
      } else if (index === 3) {
        payload = 'line-1\nline-2\nline-3';
      }
      return createMessage({
        id: `msg-${index}`,
        payload,
        endpoints:
          index === 2
            ? { source: 'chrome_extension', destination: 'server' }
            : { source: 'client', destination: 'server' },
      });
    });
    const screen = await renderMessageTable({
      socket: createClosedSocket(),
      messages,
      containerHeight: 240,
    });

    const grid = screen.getByTestId('message-table');
    const gridElement = grid.element();
    const scrollContainer = findScrollContainer(gridElement);

    const headerRow = gridElement.querySelector('thead tr');
    expect(headerRow?.getBoundingClientRect().height).toBeCloseTo(32, 0);

    const headers = grid.getByRole('columnheader');
    const dataHeaderWidth = headers.nth(0).element().getBoundingClientRect().width;
    const timeHeaderWidth = headers.nth(1).element().getBoundingClientRect().width;
    expect(timeHeaderWidth).toBeCloseTo(100, 0);
    expect(dataHeaderWidth).toBeGreaterThan(timeHeaderWidth);
    expect(gridElement.getBoundingClientRect().width).toBeLessThanOrEqual(
      scrollContainer.clientWidth + 1,
    );

    const visibleRows = getVisibleBodyRows(gridElement);
    expect(visibleRows.length).toBeGreaterThan(4);
    for (const row of visibleRows) {
      expect(row.getBoundingClientRect().height).toBeCloseTo(25, 0);
    }

    // header + 120 messages + close row
    expect(scrollContainer.scrollHeight).toBeCloseTo(32 + 121 * 25, -1);

    scrollContainer.scrollTop = scrollContainer.scrollHeight;
    scrollContainer.dispatchEvent(new Event('scroll'));
    const closeRow = screen.getByTestId('message-table-close-row');
    await expect.element(closeRow).toBeVisible();
    expect(closeRow.element().getBoundingClientRect().height).toBeCloseTo(25, 0);
    await expect.poll(() => isRowFullyVisible({ row: closeRow.element(), gridElement })).toBe(true);
  });

  it('truncates very large payload previews in the table', async () => {
    const payload = 'x'.repeat(5000);
    const screen = await renderMessageTable({
      messages: [createMessage({ id: 'msg-1', payload })],
    });

    const row = getVisibleBodyRows(screen.getByTestId('message-table').element())[0];
    const dataCellText = row?.querySelector('[role="gridcell"]')?.textContent ?? '';
    expect(dataCellText).toContain(`${'x'.repeat(4000)}…`);
    expect(dataCellText).not.toContain('x'.repeat(4001));
  });

  it('copies the full message payload to the clipboard from the row context menu', async () => {
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    const payload = `${'y'.repeat(5000)}-end`;
    const screen = await renderMessageTable({
      messages: [createMessage({ id: 'msg-1', payload })],
    });

    const row = getVisibleBodyRows(screen.getByTestId('message-table').element())[0];
    expect(row).toBeDefined();
    await userEvent.click(row as Element, { button: 'right' });
    await screen.getByRole('menuitem', { name: 'Copy to Clipboard' }).click();

    await expect.poll(() => writeText.mock.calls.length).toBe(1);
    expect(writeText).toHaveBeenCalledWith(payload);
    writeText.mockRestore();
  });

  it('does not change selection when a row context menu is opened and dismissed', async () => {
    const screen = await renderMessageTable({
      messages: [
        createMessage({ id: 'msg-1', payload: 'selected one' }),
        createMessage({ id: 'msg-2', payload: 'other one' }),
      ],
      selectedMessageId: 'msg-1',
      manageSelection: true,
    });

    const selectedRow = screen.getByRole('row', { name: /selected one/ });
    const otherRow = screen.getByRole('row', { name: /other one/ });
    // Radix hides the rest of the page from the accessibility tree while the menu is open,
    // so keep direct element references instead of re-querying by role
    const selectedRowElement = selectedRow.element();
    const otherRowElement = otherRow.element();

    await otherRow.click({ button: 'right' });
    await expect
      .element(screen.getByRole('menuitem', { name: 'Copy to Message Composer' }))
      .toBeVisible();
    // the context menu's open state must not leak onto the row's data-state
    expect(otherRowElement.hasAttribute('data-state')).toBe(false);
    expect(selectedRowElement.getAttribute('data-state')).toBe('selected');
    await userEvent.keyboard('{Escape}');
    await expect
      .element(screen.getByRole('menuitem', { name: 'Copy to Message Composer' }))
      .not.toBeInTheDocument();
    await expect.element(otherRow).not.toHaveAttribute('data-state');

    await selectedRow.click({ button: 'right' });
    await userEvent.keyboard('{Escape}');

    expect(screen.callbacks.onSelectMessage).not.toHaveBeenCalled();
    await expect.element(selectedRow).toHaveAttribute('aria-selected', 'true');
    await expect.element(selectedRow).toHaveAttribute('data-state', 'selected');
    await expect.element(otherRow).toHaveAttribute('aria-selected', 'false');
    await expect.element(otherRow).not.toHaveAttribute('data-state');
    await expectActiveDescendantInSelectedRow(screen.getByTestId('message-table').element());
  });

  it('does not offer a context menu on the close row', async () => {
    const screen = await renderMessageTable({
      socket: createClosedSocket(),
      messages: [createMessage({ id: 'msg-1', payload: 'ping' })],
    });

    await screen.getByTestId('message-table-close-row').click({ button: 'right' });
    await expect
      .element(screen.getByRole('menuitem', { name: 'Copy to Clipboard' }))
      .not.toBeInTheDocument();
    expect(screen.callbacks.onCopyToComposer).not.toHaveBeenCalled();
  });

  it('acknowledges an unseen custom message even when it is filtered out', async () => {
    const messages = [
      createMessage({ id: 'msg-1', payload: 'ping' }),
      createMessage({
        id: 'msg-2',
        payload: 'custom',
        endpoints: { source: 'chrome_extension', destination: 'server' },
      }),
    ];
    const screen = await renderMessageTable({ messages });

    expect(screen.callbacks.onCustomMessageSeen).not.toHaveBeenCalled();

    await screen.getByRole('searchbox', { name: 'Search Messages' }).fill('ping');
    await expect.element(screen.getByText('custom', { exact: true })).not.toBeInTheDocument();

    await screen.rerenderWith({ unseenCustomMessageId: 'msg-2' });
    expect(screen.callbacks.onCustomMessageSeen).toHaveBeenCalledTimes(1);
  });

  it.each([
    { description: 'no rows', socket: createOpenSocket() },
    { description: 'only the close row', socket: createClosedSocket() },
  ])(
    'prevents default arrow key scrolling even when the grid has $description',
    async ({ socket }) => {
      const screen = await renderMessageTable({ socket, messages: [] });
      const gridElement = screen.getByTestId('message-table').element() as HTMLElement;

      for (const key of ['ArrowDown', 'ArrowUp']) {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
        gridElement.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
      }
      expect(screen.callbacks.onSelectMessage).not.toHaveBeenCalled();
    },
  );

  it('leaves selection unchanged on ArrowUp when the selected message is filtered out', async () => {
    const screen = await renderMessageTable({
      socket: createClosedSocket(),
      messages: [
        createMessage({ id: 'msg-1', payload: 'alpha one' }),
        createMessage({ id: 'msg-2', payload: 'beta' }),
        createMessage({ id: 'msg-3', payload: 'alpha two' }),
      ],
      selectedMessageId: 'msg-2',
      manageSelection: true,
    });

    await screen.getByRole('searchbox', { name: 'Search Messages' }).fill('alpha');
    await expect.element(screen.getByText('beta')).not.toBeInTheDocument();

    const grid = screen.getByTestId('message-table');
    (grid.element() as HTMLElement).focus();
    await userEvent.keyboard('{ArrowUp}');

    expect(screen.callbacks.onSelectMessage).not.toHaveBeenCalled();
    expect(grid.element().querySelectorAll('tbody tr[aria-selected="true"]')).toHaveLength(0);
    await expect.element(grid).not.toHaveAttribute('aria-activedescendant');
  });

  // Pending DataGrid refactor (docs/data-grid-contract.md §2): ArrowDown with a selection that
  // is not among the displayed rows selects the first selectable row. Today's MessageTable does
  // nothing. Remove `.fails` once DataGrid implements the contract.
  it.fails(
    'selects the first displayed message on ArrowDown when the selected message is filtered out',
    async () => {
      const screen = await renderMessageTable({
        socket: createClosedSocket(),
        messages: [
          createMessage({ id: 'msg-1', payload: 'alpha one' }),
          createMessage({ id: 'msg-2', payload: 'beta' }),
          createMessage({ id: 'msg-3', payload: 'alpha two' }),
        ],
        selectedMessageId: 'msg-2',
        manageSelection: true,
      });

      await screen.getByRole('searchbox', { name: 'Search Messages' }).fill('alpha');
      await expect.element(screen.getByText('beta')).not.toBeInTheDocument();

      const grid = screen.getByTestId('message-table');
      (grid.element() as HTMLElement).focus();
      await userEvent.keyboard('{ArrowDown}');

      expect(screen.callbacks.onSelectMessage).toHaveBeenCalledWith('msg-1');
      await expect
        .element(screen.getByRole('row', { name: /alpha one/ }))
        .toHaveAttribute('aria-selected', 'true');
      await expectActiveDescendantInSelectedRow(grid.element());
    },
  );

  // Pending DataGrid refactor (docs/data-grid-contract.md §2): ArrowDown with no current
  // selection in `rows` selects the first selectable row and scrolls it into view. Today's
  // MessageTable selects msg-0 without scrolling back to index 0. Remove `.fails` once DataGrid
  // implements the contract.
  it.fails(
    'scrolls the first selectable message into view on ArrowDown when scrolled away without a selection',
    async () => {
      const messages = Array.from({ length: 120 }, (_, index) =>
        createMessage({ id: `msg-${index}`, payload: `message-${index}` }),
      );
      const screen = await renderMessageTable({
        messages,
        manageSelection: true,
        containerHeight: 240,
      });

      const grid = screen.getByTestId('message-table');
      const scrollContainer = findScrollContainer(grid.element());
      scrollContainer.scrollTop = 2000;
      scrollContainer.dispatchEvent(new Event('scroll'));
      await expect.element(screen.getByText('message-0', { exact: true })).not.toBeInTheDocument();

      (grid.element() as HTMLElement).focus();
      await userEvent.keyboard('{ArrowDown}');

      expect(screen.callbacks.onSelectMessage).toHaveBeenCalledWith('msg-0');
      const row0 = screen.getByRole('row', { name: /message-0\b/ });
      await expect.element(row0, { timeout: 500 }).toHaveAttribute('aria-selected', 'true');
      await expect
        .poll(() => isRowFullyVisible({ row: row0.element(), gridElement: grid.element() }))
        .toBe(true);
      await expectActiveDescendantInSelectedRow(grid.element());
    },
  );

  // Pending DataGrid refactor (docs/data-grid-contract.md §2): DataGrid renders a sticky header
  // of `headerHeight` pixels. Today's MessageTable header scrolls out of view. Remove `.fails`
  // once DataGrid implements the contract.
  it.fails(
    'keeps the header row sticky at the top of the scroll viewport while scrolling',
    async () => {
      const messages = Array.from({ length: 120 }, (_, index) =>
        createMessage({ id: `msg-${index}`, payload: `message-${index}` }),
      );
      const screen = await renderMessageTable({
        messages,
        containerHeight: 240,
      });

      const grid = screen.getByTestId('message-table');
      const scrollContainer = findScrollContainer(grid.element());
      scrollContainer.scrollTop = 500;
      scrollContainer.dispatchEvent(new Event('scroll'));
      await expect.element(screen.getByText('message-0', { exact: true })).not.toBeInTheDocument();

      const viewportTop = scrollContainer.getBoundingClientRect().top;
      const headers = grid.getByRole('columnheader');
      for (const header of [headers.nth(0).element(), headers.nth(1).element()]) {
        const rect = header.getBoundingClientRect();
        expect(rect.height).toBeCloseTo(32, 0);
        expect(rect.top).toBeCloseTo(viewportTop, 0);
      }
    },
  );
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

async function selectDirectionFilter(
  screen: Awaited<ReturnType<typeof renderMessageTable>>,
  option: 'All' | 'Sent' | 'Received',
) {
  await screen.getByRole('combobox', { name: 'Filter messages' }).click();
  await screen.getByRole('option', { name: option }).click();
  await expect.element(screen.getByRole('listbox')).not.toBeInTheDocument();
  // Radix Select returns focus to its trigger once closed
  await expect
    .poll(() => document.activeElement)
    .toBe(screen.getByRole('combobox', { name: 'Filter messages' }).element());
}

/** Asserts that aria-activedescendant resolves to a mounted grid row or cell inside the selected row */
async function expectActiveDescendantInSelectedRow(gridElement: Element) {
  await expect.poll(() => gridElement.getAttribute('aria-activedescendant')).toBeTruthy();
  const activeId = gridElement.getAttribute('aria-activedescendant') ?? '';
  const activeElement = document.getElementById(activeId);
  const selectedRows = gridElement.querySelectorAll('tbody tr[aria-selected="true"]');
  expect(selectedRows).toHaveLength(1);
  expect(activeElement).not.toBeNull();
  expect(['row', 'gridcell']).toContain(activeElement?.getAttribute('role'));
  expect(selectedRows[0]?.contains(activeElement)).toBe(true);
}

/**
 * True when the row is entirely within the scroll viewport and not covered by the table header
 * (whether sticky positioning is applied to `thead` or `th`, or not sticky at all).
 */
function isRowFullyVisible({ row, gridElement }: { row: Element; gridElement: Element }): boolean {
  const viewportRect = findScrollContainer(gridElement).getBoundingClientRect();
  const headerElement = gridElement.querySelector('thead th') ?? gridElement.querySelector('thead');
  const headerRect = headerElement?.getBoundingClientRect();
  const topBound = Math.max(viewportRect.top, headerRect?.bottom ?? viewportRect.top);
  const rowRect = row.getBoundingClientRect();
  return rowRect.top >= topBound - 1 && rowRect.bottom <= viewportRect.bottom + 1;
}
