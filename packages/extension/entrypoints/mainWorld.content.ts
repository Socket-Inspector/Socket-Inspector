import { defineContentScript } from '#imports';
import type { Packet, SocketDetails, SocketMessagePacket } from '@/utils/sharedTypes/sharedTypes';
import { isSocketIO } from '@/utils/socketIO/isSocketIO';
import { WindowConnector } from '@/utils/windowMessaging';
import {
  type InterceptedSocket,
  type SocketObserver,
  patchWebSocket,
} from '@socket-inspector/interceptor';

type SocketConnection = {
  socket: SocketDetails;
  interceptedSocket: InterceptedSocket;
};

const patchSocketSync = () => {
  const windowConnector = new WindowConnector({ window, location: 'MAIN_WORLD' }).connect();
  const sockets = new Map<SocketDetails['id'], SocketConnection>();

  patchWebSocket(window, {
    onSocket: (interceptedSocket) => {
      // host page constructed a WebSocket instance
      const socketUrl = interceptedSocket.url;

      const socketId = crypto.randomUUID();

      const connection: SocketConnection = {
        socket: {
          id: socketId,
          url: socketUrl,
          status: 'CONNECTING',
          isPaused: false,
        },
        interceptedSocket,
      };

      sockets.set(socketId, connection);

      const sendSocketDetailsPacket = () => {
        windowConnector.sendPacket({
          type: 'SocketDetailsPacket',
          payload: { socket: connection.socket },
        });
      };

      const observer: SocketObserver = {
        onOpen: () => {
          // server responded to the websocket handshake, and the connection is now open
          connection.socket = { ...connection.socket, status: 'OPEN' };
          sendSocketDetailsPacket();
        },
        onMessage: (message) => {
          if (connection.socket.isPaused) {
            // block the message from reaching its destination
            return 'block';
          }

          if (message.type !== 'text') {
            return 'pass';
          }

          if (message.direction === 'client-to-server') {
            // client sent a message
            const clientMessagePacket: SocketMessagePacket = {
              type: 'SocketMessagePacket',
              payload: {
                socket: connection.socket,
                message: {
                  id: crypto.randomUUID(),
                  timestampISO: new Date().toISOString(),
                  endpoints: {
                    source: 'client',
                    destination: 'server',
                  },
                  payload: message.data,
                },
              },
            };

            windowConnector.sendPacket(clientMessagePacket);
          } else if (message.direction === 'server-to-client') {
            // message received from server
            const serverMessagePacket: SocketMessagePacket = {
              type: 'SocketMessagePacket',
              payload: {
                socket: connection.socket,
                message: {
                  id: crypto.randomUUID(),
                  timestampISO: new Date().toISOString(),
                  endpoints: {
                    source: 'server',
                    destination: 'client',
                  },
                  payload: message.data,
                },
              },
            };

            windowConnector.sendPacket(serverMessagePacket);
          }

          return 'pass';
        },
        onClose: ({ code, reason, wasClean }) => {
          // socket was closed. fires regardless of whether the client, server,
          //  network, or extension initiated the closure
          connection.socket = {
            ...connection.socket,
            status: 'CLOSED',
            closeDetails: {
              code,
              reason,
              wasClean,
              timestampISO: new Date().toISOString(),
            },
          };
          sendSocketDetailsPacket();
        },
      };

      sendSocketDetailsPacket();

      if (isSocketIO(socketUrl)) {
        windowConnector.sendPacket({
          type: 'DetectedSocketIOPacket',
          payload: { socketId },
        });
      }

      return observer;
    },
  });

  windowConnector.subscribe((packet: Packet) => {
    if (packet.type === 'UserInjectedSocketMessagePacket') {
      const { message } = packet.payload;
      const connection = sockets.get(message.socketId);

      if (!connection) {
        return;
      }

      if (message.destination === 'client') {
        const result = connection.interceptedSocket.sendToClient(message.payload);

        if (!result.ok) {
          return;
        }

        const clientMessagePacket: SocketMessagePacket = {
          type: 'SocketMessagePacket',
          payload: {
            socket: connection.socket,
            message: {
              id: crypto.randomUUID(),
              timestampISO: new Date().toISOString(),
              endpoints: {
                source: 'chrome_extension',
                destination: 'client',
              },
              payload: message.payload,
            },
          },
        };
        windowConnector.sendPacket(clientMessagePacket);
      } else if (message.destination === 'server') {
        const result = connection.interceptedSocket.sendToServer(message.payload);

        if (!result.ok) {
          return;
        }

        const serverMessagePacket: SocketMessagePacket = {
          type: 'SocketMessagePacket',
          payload: {
            socket: connection.socket,
            message: {
              id: crypto.randomUUID(),
              timestampISO: new Date().toISOString(),
              endpoints: {
                source: 'chrome_extension',
                destination: 'server',
              },
              payload: message.payload,
            },
          },
        };
        windowConnector.sendPacket(serverMessagePacket);
      }
    } else if (packet.type === 'PauseSocketPacket' || packet.type === 'ResumeSocketPacket') {
      const { socketId } = packet.payload;
      const connection = sockets.get(socketId);

      if (!connection) {
        return;
      }

      connection.socket = {
        ...connection.socket,
        isPaused: packet.type === 'PauseSocketPacket',
      };

      windowConnector.sendPacket({
        type: 'SocketDetailsPacket',
        payload: { socket: connection.socket },
      });
    } else if (packet.type === 'CloseConnectionPacket') {
      const { socketId, code, reason } = packet.payload;
      const connection = sockets.get(socketId);
      if (!connection) {
        return;
      }
      connection.interceptedSocket.close({ code, reason });
    }
  });
};

export default defineContentScript({
  matches: ['*://*/*'],
  runAt: 'document_start',
  world: 'MAIN',
  allFrames: false,
  main: () => {
    patchSocketSync();
  },
});
