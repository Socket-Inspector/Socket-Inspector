import { test } from '../fixtures';
import { assertNotVisible, assertVisible } from '../playwrightHelpers';

test('the close panel closes both the client and server', async ({ extension, harness }) => {
  const hostPage = await harness.openHostPage();
  await extension.focus();

  const connection = hostPage.connection;

  await extension.sidebar.assertSidebarSockets([{ url: connection.url, status: 'Connected' }]);

  await extension.sidebar.clickSocketCloseButton(connection.url);
  await assertVisible(extension.closeSocket.locators.header);
  await extension.sidebar.assertSidebarSockets([{ url: connection.url, status: 'Connected' }]);
  await extension.closeSocket.locators.submitButton.click();

  await connection.client.expectClosed({ code: 1000, reason: '' });
  await connection.server.expectClosed({ code: 1000, reason: '' });
  await extension.sidebar.assertSidebarSockets([{ url: connection.url, status: 'Disconnected' }]);
});

test('the close panel sends the selected close code and reason to the client', async ({
  extension,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  await extension.focus();

  const connection = hostPage.connection;

  await extension.sidebar.assertSidebarSockets([{ url: connection.url, status: 'Connected' }]);

  await extension.sidebar.clickSocketCloseButton(connection.url);
  await assertVisible(extension.closeSocket.locators.header);
  await extension.closeSocket.selectCloseCode('1008');
  await extension.closeSocket.enterCloseReason('Session ended');
  await extension.closeSocket.locators.submitButton.click();

  await connection.client.expectClosed({ code: 1008, reason: 'Session ended' });
  // The browser can't send 1008 from the client side, so the server only needs to see a close.
  await connection.server.expectClosed();
  await extension.sidebar.assertSidebarSockets([{ url: connection.url, status: 'Disconnected' }]);
});

test('hovering the sidebar close button displays the close tooltip', async ({
  extension,
  harness,
  page,
}) => {
  const hostPage = await harness.openHostPage();
  await extension.focus();

  const connection = hostPage.connection;

  await extension.sidebar.assertSidebarSockets([{ url: connection.url, status: 'Connected' }]);
  await assertNotVisible(extension.sidebar.locators.closeConnectionTooltip);

  await extension.sidebar.hoverSocketCloseButton(connection.url);
  await assertVisible(extension.sidebar.locators.closeConnectionTooltip);

  await page.mouse.move(0, 0, { steps: 5 });
  await assertNotVisible(extension.sidebar.locators.closeConnectionTooltip);

  await extension.sidebar.hoverSocketCloseButton(connection.url);
  await assertVisible(extension.sidebar.locators.closeConnectionTooltip);

  await extension.sidebar.clickSocketCloseButton(connection.url);
  await assertNotVisible(extension.sidebar.locators.closeConnectionTooltip);
  await assertVisible(extension.closeSocket.locators.header);
});
