/* oxlint-disable no-empty-pattern */
import { test as base } from '@playwright/test';
import { type Client, startClient } from './client';
import { throwIfAny } from './errors';
import { createTestInterceptor } from './interceptor';
import { bundleInterceptor } from './interceptorBundle';
import { startServer } from './server';
import type { TestClient, TestInterceptor, TestServer } from './types';

export type {
  BinaryData,
  ClientCloseDetails,
  ClientReceivedMessage,
  ClientSocket,
  CloseOptions,
  HarnessConsumer,
  HeldHandshake,
  HttpUrl,
  InterceptorCloseOptions,
  OpenSocketOptions,
  ReceivedMessage,
  RequestPath,
  ServerCloseDetails,
  ServerSocket,
  TestClient,
  TestInterceptedSocket,
  TestInterceptor,
  TestServer,
  TimelineEntry,
  WsUrl,
} from './types';
export type { HarnessWindow } from './pageTypes';

export type HarnessOptions = {
  /**
   * If true, then the interceptor patches the page's `WebSocket`.
   * Otherwise, the page uses the native `WebSocket`.
   */
  patched: boolean;
};

export type TestFixtures = {
  server: TestServer;
  client: TestClient;
  /**
   * The harness consumer's view of the interceptor. Requires `patched`. A test that uses
   * it must read every socket, message and consumer error the interceptor reports.
   */
  interceptor: TestInterceptor;
};

type InternalFixtures = {
  /** The host page, set up and opened for every test. Shared by `client` and `interceptor`. */
  clientSession: Client;
};

export type WorkerFixtures = {
  interceptorBundle: string;
};

export const test = base.extend<HarnessOptions & TestFixtures & InternalFixtures, WorkerFixtures>({
  patched: [true, { option: true }],
  interceptorBundle: [
    async ({}, use) => {
      await use(await bundleInterceptor());
    },
    { scope: 'worker' },
  ],
  server: async ({}, use) => {
    const errors: Error[] = [];
    const { server, findUnreadMessages, findUnclaimedConnections, stop } = await startServer({
      onError: (error) => {
        errors.push(error);
      },
    });
    try {
      await use(server);
      errors.push(...findUnreadMessages(), ...findUnclaimedConnections());
    } finally {
      await stop();
    }
    throwIfAny(errors);
  },
  clientSession: [
    async ({ page, server, interceptorBundle, patched }, use) => {
      const errors: Error[] = [];
      const clientSession = await startClient({
        page,
        httpUrl: server.httpUrl,
        interceptorBundle: patched ? interceptorBundle : undefined,
        onError: (error) => {
          errors.push(error);
        },
      });
      await use(clientSession);
      errors.push(...(await clientSession.findUnreadMessages()));
      throwIfAny(errors);
    },
    // Even a test that only uses `page` gets the host page, patched or not.
    { auto: true },
  ],
  client: async ({ clientSession }, use) => {
    await use(clientSession.client);
  },
  interceptor: async ({ page, clientSession, patched }, use) => {
    if (!patched) {
      throw new Error('the interceptor fixture needs a patched page');
    }
    const errors: Error[] = [];
    const { interceptor, record, findUnread } = createTestInterceptor({
      page,
      onError: (error) => {
        errors.push(error);
      },
    });
    clientSession.setConsumerListener(record);
    await use(interceptor);
    await clientSession.flushPageEvents();
    errors.push(...findUnread());
    throwIfAny(errors);
  },
});

export const expect = test.expect;
