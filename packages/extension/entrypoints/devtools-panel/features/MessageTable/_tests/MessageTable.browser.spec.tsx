import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { SocketDetails, SocketMessage } from '@/domain/socket';
import { MessageTable, type MessageTableProps } from '../MessageTable';

// TODO: these are throwaway tests that will be replaced later

describe('MessageTable', () => {
  it('renders messages and selects a row on click', async () => {
    const onSelectMessage = vi.fn();
    const messages = [
      createMessage({ id: 'msg-1', payload: 'hello server', direction: 'sent' }),
      createMessage({ id: 'msg-2', payload: 'hello client', direction: 'received' }),
    ];

    const screen = await renderMessageTable({ messages, onSelectMessage });

    await expect.element(screen.getByRole('grid', { name: 'Captured Messages' })).toBeVisible();
    await expect.element(screen.getByText('hello server')).toBeVisible();
    await expect.element(screen.getByText('hello client')).toBeVisible();

    await screen.getByText('hello client').click();

    expect(onSelectMessage).toHaveBeenCalledWith('msg-2');
  });

  it('filters visible messages by search text', async () => {
    const onSearchChange = vi.fn();
    const messages = [
      createMessage({ id: 'msg-1', payload: 'ping payload', direction: 'sent' }),
      createMessage({ id: 'msg-2', payload: 'pong payload', direction: 'received' }),
    ];

    const screen = await renderMessageTable({ messages, onSearchChange });

    await screen.getByRole('searchbox', { name: 'Search Messages' }).fill('pong');

    expect(onSearchChange).toHaveBeenCalled();
    await expect.element(screen.getByText('pong payload')).toBeVisible();
    await expect.element(screen.getByText('ping payload')).not.toBeInTheDocument();
  });
});

async function renderMessageTable(overrides: Partial<MessageTableProps> = {}) {
  const defaultSocket: SocketDetails = {
    id: 'socket-1',
    url: 'wss://example.com/socket',
    isPaused: false,
    status: 'OPEN',
  };

  const props: MessageTableProps = {
    socket: defaultSocket,
    messages: [],
    onSelectMessage: vi.fn(),
    onFilterChange: vi.fn(),
    onSearchChange: vi.fn(),
    onClearMessages: vi.fn(),
    onTogglePause: vi.fn(),
    onCopyToComposer: vi.fn(),
    onCustomMessageSeen: vi.fn(),
    ...overrides,
  };

  return render(
    <div className="h-[400px] w-[600px]">
      <MessageTable {...props} />
    </div>,
  );
}

type CreateMessageOptions = {
  id: string;
  payload: string;
  direction: 'sent' | 'received';
  timestampISO?: string;
};

function createMessage({
  id,
  payload,
  direction,
  timestampISO = '2026-01-01T12:00:00.123Z',
}: CreateMessageOptions): SocketMessage {
  const endpoints =
    direction === 'sent'
      ? { source: 'client' as const, destination: 'server' as const }
      : { source: 'server' as const, destination: 'client' as const };

  return {
    id,
    payload,
    timestampISO,
    endpoints,
  };
}
