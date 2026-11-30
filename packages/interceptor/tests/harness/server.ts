import { createServer, type IncomingMessage, type Server as HttpServer } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { WebSocketServer } from 'ws';
import { createAsyncQueue } from './async';
import { createServerSocket } from './serverSocket';
import type { OnError, RequestPath, ServerSocket, TestServer } from './types';

export type Server = {
  server: TestServer;
  /** Errors for messages any server socket received that the test never read. */
  findUnreadMessages: () => Error[];
  /** Errors for connections the server accepted that `waitForConnection` never returned. */
  findUnclaimedConnections: () => Error[];
  stop: () => Promise<void>;
};

/**
 * One `holdNextHandshake()` call. `proceed` is set once the upgrade request it claimed
 * arrives; `released` once the test lets it through. The handshake completes when both are.
 */
type HandshakeHold = {
  kind: 'hold';
  released: boolean;
  proceed: (() => void) | undefined;
  rawSocket: Socket | undefined;
};

/** One `rejectNextHandshake()` call. */
type HandshakeRejection = {
  kind: 'reject';
};

/** What to do with an upgrade request, instead of completing the handshake right away. */
type HandshakePlan = HandshakeHold | HandshakeRejection;

export type StartServerArgs = {
  onError: OnError;
};

/** Starts an HTTP server that serves the host page and accepts WebSocket upgrades. */
export async function startServer({ onError }: StartServerArgs): Promise<Server> {
  const httpServer = createServer((_request, response) => {
    response
      .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
      .end(HOST_PAGE_HTML);
  });
  const websocketServer = new WebSocketServer({ noServer: true });
  const connections = createAsyncQueue<ServerSocket>();
  const unreadMessageCheckers: (() => Error[])[] = [];
  /** Claimed by upgrade requests in arrival order. */
  const unclaimedPlans: HandshakePlan[] = [];
  const claimedHolds: HandshakeHold[] = [];

  const completeHandshake = (request: IncomingMessage, rawSocket: Socket, head: Buffer) => {
    websocketServer.handleUpgrade(request, rawSocket, head, (websocket) => {
      const { serverSocket, findUnreadMessages } = createServerSocket({
        websocket,
        // An upgrade request's target is always origin-form: a path starting with `/`.
        path: (request.url ?? '/') as RequestPath,
        onError,
      });
      unreadMessageCheckers.push(findUnreadMessages);
      connections.push(serverSocket);
    });
  };

  httpServer.on('upgrade', (request: IncomingMessage, rawSocket: Socket, head: Buffer) => {
    const plan = unclaimedPlans.shift();
    if (!plan) {
      completeHandshake(request, rawSocket, head);
      return;
    }
    if (plan.kind === 'reject') {
      rawSocket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return;
    }
    const hold = plan;
    claimedHolds.push(hold);
    hold.rawSocket = rawSocket;
    hold.proceed = () => {
      completeHandshake(request, rawSocket, head);
    };
    if (hold.released) {
      hold.proceed();
    }
  });
  websocketServer.on('error', onError);

  const { host, port } = await listen(httpServer);

  const server: TestServer = {
    httpUrl: `http://${host}:${port}/`,
    getWsUrl(path) {
      return `ws://${host}:${port}${path}`;
    },
    waitForConnection: connections.next,
    holdNextHandshake() {
      const hold: HandshakeHold = {
        kind: 'hold',
        released: false,
        proceed: undefined,
        rawSocket: undefined,
      };
      unclaimedPlans.push(hold);
      return {
        release() {
          if (hold.released) {
            return;
          }
          hold.released = true;
          hold.proceed?.();
        },
      };
    },
    rejectNextHandshake() {
      unclaimedPlans.push({ kind: 'reject' });
    },
  };

  return {
    server,
    findUnreadMessages() {
      return unreadMessageCheckers.flatMap((check) => check());
    },
    findUnclaimedConnections() {
      const paths = connections.unread().map((serverSocket) => serverSocket.path);
      if (paths.length === 0) {
        return [];
      }
      // Usually a connection the test didn't expect, such as a duplicate.
      return [
        new Error(
          `server accepted connections waitForConnection() never returned: ${JSON.stringify(paths)}`,
        ),
      ];
    },
    async stop() {
      for (const hold of claimedHolds) {
        if (!hold.released) {
          hold.rawSocket?.destroy();
        }
      }
      await closeWebsocketServer(websocketServer);
      await closeHttpServer(httpServer);
    },
  };
}

type ListenAddress = {
  host: string;
  port: number;
};

async function listen(httpServer: HttpServer): Promise<ListenAddress> {
  const LOOPBACK_HOST = '127.0.0.1';
  const FREE_PORT = 0;
  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(FREE_PORT, LOOPBACK_HOST, () => {
      httpServer.off('error', reject);
      resolve();
    });
  });
  return { host: LOOPBACK_HOST, port: (httpServer.address() as AddressInfo).port };
}

async function closeWebsocketServer(websocketServer: WebSocketServer): Promise<void> {
  for (const client of websocketServer.clients) {
    client.terminate();
  }
  await new Promise<void>((resolve) => {
    websocketServer.close(() => {
      resolve();
    });
  });
}

async function closeHttpServer(httpServer: HttpServer): Promise<void> {
  httpServer.closeAllConnections();
  await new Promise<void>((resolve, reject) => {
    httpServer.close((error) => {
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    });
  });
}

const HOST_PAGE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Interceptor test page</title>
    <link rel="icon" href="data:," />
  </head>
  <body></body>
</html>`;
