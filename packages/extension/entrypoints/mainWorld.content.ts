import { defineContentScript } from '#imports';
import type { SocketDetails } from '@/domain/socket';
import type { Packet } from '@/utils/sharedTypes/sharedTypes';
import { isSocketIO } from '@/utils/socketIO/isSocketIO';
import { WindowConnector } from '@/utils/windowMessaging';
import {
  type CloseDetails,
  type InterceptedMessage,
  type InterceptedSocket,
  type SocketObserver,
  patchWebSocket,
} from '@socket-inspector/interceptor';

type SocketConnection = { socket: SocketDetails; interceptedSocket: InterceptedSocket };

const patchSocketSync = () => {
  const windowConnector = new WindowConnector({ window, location: 'MAIN_WORLD' }).connect();
  const sockets = new Map<SocketDetails['id'], SocketConnection>();

  patchWebSocket(window, {
    onSocket: (interceptedSocket: InterceptedSocket) => {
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

      const observer: SocketObserver = {
        onOpen: () => {
          connection.socket = {
            ...connection.socket,
            status: 'OPEN',
          };
          windowConnector.sendPacket({
            type: 'SocketDetailsPacket',
            payload: { socket: connection.socket },
          });
        },
        onMessage: (message: InterceptedMessage) => {
          if (connection.socket.isPaused) {
            return 'block';
          }

          if (message.type !== 'text') {
            return 'pass';
          }

          if (message.direction === 'client-to-server') {
            windowConnector.sendPacket({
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
            });
          } else if (message.direction === 'server-to-client') {
            windowConnector.sendPacket({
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
            });
          }

          return 'pass';
        },
        onClose: (closeDetails: CloseDetails) => {
          connection.socket = {
            ...connection.socket,
            status: 'CLOSED',
            closeDetails: {
              code: closeDetails.code,
              reason: closeDetails.reason,
              wasClean: closeDetails.wasClean,
              timestampISO: new Date().toISOString(),
            },
          };
          windowConnector.sendPacket({
            type: 'SocketDetailsPacket',
            payload: { socket: connection.socket },
          });
        },
      };

      windowConnector.sendPacket({
        type: 'SocketDetailsPacket',
        payload: { socket: connection.socket },
      });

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
        const WEBSOCKET_OPEN = 1;
        if (connection.interceptedSocket.readyState !== WEBSOCKET_OPEN) {
          return;
        }
        windowConnector.sendPacket({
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
        });
        connection.interceptedSocket.sendToClient(message.payload);
      } else if (message.destination === 'server') {
        const result = connection.interceptedSocket.sendToServer(message.payload);
        if (!result.ok) {
          return;
        }
        windowConnector.sendPacket({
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
        });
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
