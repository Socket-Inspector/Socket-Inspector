import { expect, test } from '../fixtures';

test('the close panel closes both the client and server', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await extension.focus();
  await extension.sidebar.assertSockets([{ url: connection.url, status: 'Connected' }]);

  await extension.sidebar.clickSocketCloseButton(connection.url);
  await expect(extension.closeSocketPopup.header).toBeVisible();
  await extension.sidebar.assertSockets([{ url: connection.url, status: 'Connected' }]);
  await extension.closeSocketPopup.submitButton.click();

  await connection.client.expectClosed({ code: 1000, reason: '' });
  await connection.server.expectClosed({ code: 1000, reason: '' });
  await extension.sidebar.assertSockets([{ url: connection.url, status: 'Disconnected' }]);
});

test('the close panel sends the selected close code and reason to the client', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await extension.focus();
  await extension.sidebar.assertSockets([{ url: connection.url, status: 'Connected' }]);

  await extension.sidebar.clickSocketCloseButton(connection.url);
  await expect(extension.closeSocketPopup.header).toBeVisible();
  await extension.closeSocketPopup.selectCloseCode('1008');
  await extension.closeSocketPopup.enterCloseReason('Session ended');
  await extension.closeSocketPopup.submitButton.click();

  await connection.client.expectClosed({ code: 1008, reason: 'Session ended' });
  // The browser can't send 1008 from the client side, so the server only needs to see a close.
  await connection.server.expectClosed();
  await extension.sidebar.assertSockets([{ url: connection.url, status: 'Disconnected' }]);
});

test('hovering the sidebar close button displays the close tooltip', async ({
  extension,
  harness,
  page,
}) => {
  const hostPage = await harness.openHostPage();
  const connection = hostPage.connection;

  await extension.focus();
  await extension.sidebar.assertSockets([{ url: connection.url, status: 'Connected' }]);
  await expect(extension.sidebar.closeConnectionTooltip).not.toBeVisible();

  await extension.sidebar.hoverSocketCloseButton(connection.url);
  await expect(extension.sidebar.closeConnectionTooltip).toBeVisible();

  await page.mouse.move(0, 0, { steps: 5 });
  await expect(extension.sidebar.closeConnectionTooltip).not.toBeVisible();

  await extension.sidebar.hoverSocketCloseButton(connection.url);
  await expect(extension.sidebar.closeConnectionTooltip).toBeVisible();

  await extension.sidebar.clickSocketCloseButton(connection.url);
  await expect(extension.sidebar.closeConnectionTooltip).not.toBeVisible();
  await expect(extension.closeSocketPopup.header).toBeVisible();
});
