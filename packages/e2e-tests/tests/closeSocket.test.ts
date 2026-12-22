import { test } from '../fixtures';
import { assertNotVisible, assertVisible } from '../playwrightHelpers';

test('the close panel closes both the client and server', async ({ si, harness }) => {
  const hostPage = await harness.openHostPage();
  await si.focus();

  const connection = hostPage.connection;

  await si.sidebar.assertSidebarSockets([{ url: connection.url, status: 'Connected' }]);

  await si.sidebar.clickSocketCloseButton(connection.url);
  await assertVisible(si.closeSocket.locators.header);
  await si.sidebar.assertSidebarSockets([{ url: connection.url, status: 'Connected' }]);
  await si.closeSocket.locators.submitButton.click();

  await connection.client.expectClosed({ code: 1000, reason: '' });
  await connection.server.expectClosed({ code: 1000, reason: '' });
  await si.sidebar.assertSidebarSockets([{ url: connection.url, status: 'Disconnected' }]);
});

test('the close panel sends the selected close code and reason to the client', async ({
  si,
  harness,
}) => {
  const hostPage = await harness.openHostPage();
  await si.focus();

  const connection = hostPage.connection;

  await si.sidebar.assertSidebarSockets([{ url: connection.url, status: 'Connected' }]);

  await si.sidebar.clickSocketCloseButton(connection.url);
  await assertVisible(si.closeSocket.locators.header);
  await si.closeSocket.selectCloseCode('1008');
  await si.closeSocket.enterCloseReason('Session ended');
  await si.closeSocket.locators.submitButton.click();

  await connection.client.expectClosed({ code: 1008, reason: 'Session ended' });
  // The browser can't send 1008 from the client side, so the server only needs to see a close.
  await connection.server.expectClosed();
  await si.sidebar.assertSidebarSockets([{ url: connection.url, status: 'Disconnected' }]);
});

test('hovering the sidebar close button displays the close tooltip', async ({
  si,
  harness,
  page,
}) => {
  const hostPage = await harness.openHostPage();
  await si.focus();

  const connection = hostPage.connection;

  await si.sidebar.assertSidebarSockets([{ url: connection.url, status: 'Connected' }]);
  await assertNotVisible(si.sidebar.locators.closeConnectionTooltip);

  await si.sidebar.hoverSocketCloseButton(connection.url);
  await assertVisible(si.sidebar.locators.closeConnectionTooltip);

  await page.mouse.move(0, 0, { steps: 5 });
  await assertNotVisible(si.sidebar.locators.closeConnectionTooltip);

  await si.sidebar.hoverSocketCloseButton(connection.url);
  await assertVisible(si.sidebar.locators.closeConnectionTooltip);

  await si.sidebar.clickSocketCloseButton(connection.url);
  await assertNotVisible(si.sidebar.locators.closeConnectionTooltip);
  await assertVisible(si.closeSocket.locators.header);
});
