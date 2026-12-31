import { loader } from '@monaco-editor/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import type { SocketMessage } from '@/domain/socket';
import { monaco } from '../../../monaco';
import { MessageDetail, type MessageDetailProps } from '../MessageDetail';

beforeAll(async () => {
  loader.config({ monaco });
  await loader.init();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('MessageDetail', () => {
  it('renders empty states without showing the payload format tabs', async () => {
    const screen = await renderMessageDetail({
      isSocketClosed: false,
      socketHasMessages: false,
      selectedMessage: undefined,
    });

    await expect.element(screen.getByText('No messages captured', { exact: true })).toBeVisible();
    await expect
      .element(screen.getByRole('tablist', { name: 'Payload format' }))
      .not.toBeInTheDocument();

    await screen.rerenderWith({
      isSocketClosed: true,
      socketHasMessages: false,
    });
    await expect.element(screen.getByText('Connection closed', { exact: true })).toBeVisible();
    await expect
      .element(screen.getByRole('tablist', { name: 'Payload format' }))
      .not.toBeInTheDocument();

    await screen.rerenderWith({
      isSocketClosed: false,
      socketHasMessages: true,
      selectedMessage: undefined,
    });
    await expect.element(screen.getByText('Select a message', { exact: true })).toBeVisible();
    await expect
      .element(screen.getByRole('tablist', { name: 'Payload format' }))
      .not.toBeInTheDocument();
  });

  it('defaults to Raw and disables the JSON tab for non-JSON payloads', async () => {
    const screen = await renderMessageDetail({
      selectedMessage: createMessage({ payload: 'ping' }),
    });

    const tablist = screen.getByRole('tablist', { name: 'Payload format' });
    await expect.element(tablist).toBeVisible();

    const rawTab = screen.getByRole('tab', { name: 'Raw' });
    const jsonTab = screen.getByRole('tab', { name: 'JSON' });

    await expect.element(rawTab).toHaveAttribute('aria-selected', 'true');
    await expect.element(rawTab).toBeEnabled();
    await expect.element(jsonTab).toHaveAttribute('aria-selected', 'false');
    await expect.element(jsonTab).toBeDisabled();

    await expectEditorPayload(screen.container, 'ping');
    expect(getActiveEditorLanguage()).toBe('plaintext');
  });

  it('toggles between Raw text and 2-space formatted JSON without remounting the Monaco editor', async () => {
    const rawJson = JSON.stringify({ greeting: 'hello', items: [1, 2] });
    const formattedJson = JSON.stringify({ greeting: 'hello', items: [1, 2] }, null, 2);

    const screen = await renderMessageDetail({
      selectedMessage: createMessage({ payload: rawJson }),
    });

    const rawTab = screen.getByRole('tab', { name: 'Raw' });
    const jsonTab = screen.getByRole('tab', { name: 'JSON' });

    expect(screen.container.querySelectorAll('[role="tabpanel"]')).toHaveLength(1);
    assertSharedTabPanelWiring({ activeTab: rawTab.element(), inactiveTab: jsonTab.element() });

    await expect.element(rawTab).toHaveAttribute('aria-selected', 'true');
    await expect.element(jsonTab).toBeEnabled();
    await expect.element(screen.getByRole('tabpanel', { name: 'Raw' })).toBeVisible();
    await expectEditorPayload(screen.container, rawJson);
    expect(getActiveEditorLanguage()).toBe('plaintext');

    const initialEditorElement = screen.container.querySelector('[role="code"]');
    const initialModel = monaco.editor.getModels().at(-1);
    expect(initialEditorElement).not.toBeNull();
    expect(initialModel).toBeDefined();

    await jsonTab.click();

    await expect.element(jsonTab).toHaveAttribute('aria-selected', 'true');
    await expect.element(rawTab).toHaveAttribute('aria-selected', 'false');
    await expect.element(screen.getByRole('tabpanel', { name: 'JSON' })).toBeVisible();
    assertSharedTabPanelWiring({ activeTab: jsonTab.element(), inactiveTab: rawTab.element() });
    await expectEditorPayload(screen.container, formattedJson);
    expect(getActiveEditorLanguage()).toBe('json');
    expect(screen.container.querySelector('[role="code"]')).toBe(initialEditorElement);
    expect(monaco.editor.getModels().at(-1)).toBe(initialModel);

    await rawTab.click();

    await expect.element(rawTab).toHaveAttribute('aria-selected', 'true');
    await expect.element(jsonTab).toHaveAttribute('aria-selected', 'false');
    await expect.element(screen.getByRole('tabpanel', { name: 'Raw' })).toBeVisible();
    assertSharedTabPanelWiring({ activeTab: rawTab.element(), inactiveTab: jsonTab.element() });
    await expectEditorPayload(screen.container, rawJson);
    expect(getActiveEditorLanguage()).toBe('plaintext');
    expect(screen.container.querySelector('[role="code"]')).toBe(initialEditorElement);
    expect(monaco.editor.getModels().at(-1)).toBe(initialModel);
  });

  it.each([
    { label: 'number primitive', payload: '42', expectedJson: '42', valid: true },
    { label: 'boolean primitive', payload: 'true', expectedJson: 'true', valid: true },
    { label: 'null primitive', payload: 'null', expectedJson: 'null', valid: true },
    { label: 'string primitive', payload: '"hello"', expectedJson: '"hello"', valid: true },
    { label: 'empty payload', payload: '', expectedJson: '', valid: false },
    { label: 'whitespace payload', payload: '   ', expectedJson: '', valid: false },
    { label: 'malformed JSON', payload: '{"unclosed": 1', expectedJson: '', valid: false },
  ])('handles JSON validity for $label', async ({ payload, expectedJson, valid }) => {
    const screen = await renderMessageDetail({
      selectedMessage: createMessage({ payload }),
    });

    const jsonTab = screen.getByRole('tab', { name: 'JSON' });

    if (valid) {
      await expect.element(jsonTab).toBeEnabled();
      await jsonTab.click();
      await expect.element(jsonTab).toHaveAttribute('aria-selected', 'true');
      await expectEditorPayload(screen.container, expectedJson);
    } else {
      await expect.element(jsonTab).toBeDisabled();
      await expect
        .element(screen.getByRole('tab', { name: 'Raw' }))
        .toHaveAttribute('aria-selected', 'true');
    }
  });

  it('persists JSON preference across messages, falls back on non-JSON, and resumes on valid JSON', async () => {
    const msg1Raw = JSON.stringify({ step: 1 });
    const msg1Formatted = JSON.stringify({ step: 1 }, null, 2);
    const msg2Raw = 'plain text frame';
    const msg3Raw = JSON.stringify({ step: 3 });
    const msg3Formatted = JSON.stringify({ step: 3 }, null, 2);

    const screen = await renderMessageDetail({
      selectedMessage: createMessage({ id: 'msg-1', payload: msg1Raw }),
    });

    await screen.getByRole('tab', { name: 'JSON' }).click();
    await expectEditorPayload(screen.container, msg1Formatted);

    // Selecting a plain-text message disables JSON and falls back to Raw
    await screen.rerenderWith({
      selectedMessage: createMessage({ id: 'msg-2', payload: msg2Raw }),
    });
    await expect
      .element(screen.getByRole('tab', { name: 'Raw' }))
      .toHaveAttribute('aria-selected', 'true');
    await expect.element(screen.getByRole('tab', { name: 'JSON' })).toBeDisabled();
    await expectEditorPayload(screen.container, msg2Raw);
    expect(getActiveEditorLanguage()).toBe('plaintext');

    // Temporarily deselecting (e.g. during table search) and selecting another JSON message keeps JSON preference
    await screen.rerenderWith({ selectedMessage: undefined });
    await expect.element(screen.getByText('Select a message', { exact: true })).toBeVisible();

    await screen.rerenderWith({
      selectedMessage: createMessage({ id: 'msg-3', payload: msg3Raw }),
    });
    await expect
      .element(screen.getByRole('tab', { name: 'JSON' }))
      .toHaveAttribute('aria-selected', 'true');
    await expectEditorPayload(screen.container, msg3Formatted);
    expect(getActiveEditorLanguage()).toBe('json');

    // Explicitly switching back to Raw persists Raw on subsequent JSON messages
    await screen.getByRole('tab', { name: 'Raw' }).click();
    await screen.rerenderWith({
      selectedMessage: createMessage({ id: 'msg-1', payload: msg1Raw }),
    });
    await expect
      .element(screen.getByRole('tab', { name: 'Raw' }))
      .toHaveAttribute('aria-selected', 'true');
    await expectEditorPayload(screen.container, msg1Raw);
  });

  it('supports keyboard arrow navigation between enabled tabs', async () => {
    const rawJson = JSON.stringify({ key: 'value' });
    const formattedJson = JSON.stringify({ key: 'value' }, null, 2);

    const screen = await renderMessageDetail({
      selectedMessage: createMessage({ payload: rawJson }),
    });

    const rawTab = screen.getByRole('tab', { name: 'Raw' });
    const jsonTab = screen.getByRole('tab', { name: 'JSON' });

    (rawTab.element() as HTMLElement).focus();
    await userEvent.keyboard('{ArrowRight}');

    await expect.element(jsonTab).toHaveAttribute('aria-selected', 'true');
    await expectEditorPayload(screen.container, formattedJson);

    await userEvent.keyboard('{ArrowLeft}');

    await expect.element(rawTab).toHaveAttribute('aria-selected', 'true');
    await expectEditorPayload(screen.container, rawJson);
  });

  it('copies the currently displayed text for both Clipboard and Message Composer actions', async () => {
    const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);

    const rawJson = JSON.stringify({ action: 'subscribe', channel: 'trades' });
    const formattedJson = JSON.stringify({ action: 'subscribe', channel: 'trades' }, null, 2);
    const message = createMessage({ id: 'msg-copy', payload: rawJson });

    const screen = await renderMessageDetail({ selectedMessage: message });

    const copyClipboardBtn = screen.getByRole('button', { name: 'Copy to Clipboard' });
    const copyComposerBtn = screen.getByRole('button', { name: 'Copy to Message Composer' });

    // On Raw tab: copies compact raw payload
    await copyClipboardBtn.click();
    expect(writeTextSpy).toHaveBeenLastCalledWith(rawJson);

    await copyComposerBtn.click();
    expect(screen.callbacks.onCopyToComposer).toHaveBeenLastCalledWith(message);

    // On JSON tab: copies formatted 2-space JSON payload
    await screen.getByRole('tab', { name: 'JSON' }).click();
    await expectEditorPayload(screen.container, formattedJson);

    await copyClipboardBtn.click();
    expect(writeTextSpy).toHaveBeenLastCalledWith(formattedJson);

    await copyComposerBtn.click();
    expect(screen.callbacks.onCopyToComposer).toHaveBeenLastCalledWith({
      ...message,
      payload: formattedJson,
    });
  });
});

type RenderMessageDetailOptions = Partial<MessageDetailProps> & {
  containerHeight?: number;
};

function createMessage(overrides?: Partial<SocketMessage>): SocketMessage {
  return {
    id: 'msg-1',
    timestampISO: '2026-01-01T12:00:00.000Z',
    endpoints: { source: 'server', destination: 'client' },
    payload: 'default payload',
    ...overrides,
  };
}

async function renderMessageDetail(options: RenderMessageDetailOptions = {}) {
  const { containerHeight = 240, ...propOverrides } = options;

  const callbacks = {
    onCopyToComposer: vi.fn(),
  };

  let currentProps: MessageDetailProps = {
    theme: 'light',
    isSocketClosed: false,
    socketHasMessages: true,
    selectedMessage: createMessage(),
    ...callbacks,
    ...propOverrides,
  };

  const buildElement = (props: MessageDetailProps) => (
    <div style={{ height: containerHeight, width: 640 }}>
      <MessageDetail {...props} />
    </div>
  );

  const result = await render(buildElement(currentProps));

  const rerenderWith = async (nextOverrides: Partial<MessageDetailProps>) => {
    currentProps = { ...currentProps, ...nextOverrides };
    await result.rerender(buildElement(currentProps));
  };

  return {
    ...result,
    callbacks,
    rerenderWith,
  };
}

async function expectEditorPayload(container: Element, expectedPayload: string) {
  await expect
    .poll(() => {
      const codeElement = container.querySelector('[role="code"]');
      if (!codeElement) {
        return null;
      }
      const lines = Array.from(codeElement.querySelectorAll('.view-line'));
      if (lines.length === 0) {
        return null;
      }
      return lines.map((line) => (line.textContent ?? '').replaceAll('\u00a0', ' ')).join('\n');
    })
    .toBe(expectedPayload);
}

function getActiveEditorLanguage(): string | undefined {
  const models = monaco.editor.getModels();
  return models.at(-1)?.getLanguageId();
}

function assertSharedTabPanelWiring({
  activeTab,
  inactiveTab,
}: {
  activeTab: Element;
  inactiveTab: Element;
}) {
  const activeControlsId = activeTab.getAttribute('aria-controls');
  const inactiveControlsId = inactiveTab.getAttribute('aria-controls');
  expect(activeControlsId).toBeTruthy();
  expect(inactiveControlsId).toBe(activeControlsId);

  const panel = activeControlsId ? document.getElementById(activeControlsId) : null;
  expect(panel).not.toBeNull();
  expect(panel?.getAttribute('role')).toBe('tabpanel');
  expect(panel?.getAttribute('aria-labelledby')).toBe(activeTab.id);
}
