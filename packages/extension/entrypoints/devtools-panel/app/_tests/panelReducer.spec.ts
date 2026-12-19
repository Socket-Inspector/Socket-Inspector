import { describe, expect, it } from 'vitest';
import {
  createInitialState,
  panelReducer,
  type PanelAction,
  type PanelState,
  type SelectSocketAction,
} from '../panelReducer';
import type { SocketDetailsPacket, SocketMessagePacket } from '@/utils/sharedTypes/sharedTypes';

describe('panelReducer', () => {
  describe('SocketDetailsPacket', () => {
    it('CONNECTING to CONNECTED', () => {
      const initialState: PanelState = createInitialState();

      // Socket is CONNECTING
      const connectingAction: PanelAction = {
        type: 'SocketDetailsPacket',
        payload: {
          socket: {
            id: '0cd8ad1a-33d0-4974-b57b-3148370b8c8e',
            url: 'ws://localhost:6844/',
            status: 'CONNECTING',
            isPaused: false,
          },
        },
      };

      const connectingState = panelReducer(initialState, connectingAction);

      expect(connectingState).toEqual({
        sockets: [
          {
            id: '0cd8ad1a-33d0-4974-b57b-3148370b8c8e',
            url: 'ws://localhost:6844/',
            status: 'CONNECTING',
            isPaused: false,
          },
        ],
        socketMessages: {},
      });

      // Socket is CONNECTED
      const connectedAction: PanelAction = {
        type: 'SocketDetailsPacket',
        payload: {
          socket: {
            id: '0cd8ad1a-33d0-4974-b57b-3148370b8c8e',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
        },
      };

      const connectedState = panelReducer(connectingState, connectedAction);

      expect(connectedState).toEqual({
        sockets: [
          {
            id: '0cd8ad1a-33d0-4974-b57b-3148370b8c8e',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
        ],
        socketMessages: {},
      });
    });
    it('CONNECTED to CLOSED', () => {
      const connectedState: PanelState = {
        sockets: [
          {
            id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
        ],
        socketMessages: {
          '4a2e45fc-c3d9-4429-8194-e7be165c9d3c': [
            {
              id: 'c882f18c-8f07-4e21-9681-00d5308dce7a',
              timestampISO: '2025-08-30T20:41:19.061Z',
              endpoints: { source: 'client', destination: 'server' },
              payload: '{"type":"EchoRequest","payload":{"message":"fr"}}',
            },
            {
              id: 'ad9f580b-f93f-47d8-8ee8-3cd4943314bd',
              timestampISO: '2025-08-30T20:41:19.076Z',
              endpoints: { source: 'server', destination: 'client' },
              payload: '{"type":"EchoResponse","payload":{"message":"fr"}}',
            },
          ],
        },
        selectedSocket: { id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c' },
      };

      const closedPacket: SocketDetailsPacket = {
        type: 'SocketDetailsPacket',
        payload: {
          socket: {
            id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c',
            url: 'ws://localhost:6844/',
            status: 'CLOSED',
            isPaused: false,
            closeDetails: {
              code: 1000,
              reason: '',
              wasClean: true,
              timestampISO: '2025-08-30T20:41:20.000Z',
            },
          },
        },
      };

      expect(panelReducer(connectedState, closedPacket)).toEqual({
        sockets: [
          {
            id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c',
            url: 'ws://localhost:6844/',
            status: 'CLOSED',
            isPaused: false,
            closeDetails: {
              code: 1000,
              reason: '',
              wasClean: true,
              timestampISO: '2025-08-30T20:41:20.000Z',
            },
          },
        ],
        socketMessages: {
          '4a2e45fc-c3d9-4429-8194-e7be165c9d3c': [
            {
              id: 'c882f18c-8f07-4e21-9681-00d5308dce7a',
              timestampISO: '2025-08-30T20:41:19.061Z',
              endpoints: { source: 'client', destination: 'server' },
              payload: '{"type":"EchoRequest","payload":{"message":"fr"}}',
            },
            {
              id: 'ad9f580b-f93f-47d8-8ee8-3cd4943314bd',
              timestampISO: '2025-08-30T20:41:19.076Z',
              endpoints: { source: 'server', destination: 'client' },
              payload: '{"type":"EchoResponse","payload":{"message":"fr"}}',
            },
          ],
        },
        selectedSocket: { id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c' },
      });
    });
    it('socket connects when there is a CLOSED socket with the same URL', () => {
      const startState: PanelState = {
        sockets: [
          {
            id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c',
            url: 'ws://localhost:6844/',
            status: 'CLOSED',
            isPaused: false,
            closeDetails: {
              code: 1000,
              reason: '',
              wasClean: true,
              timestampISO: '2025-08-30T20:41:20.000Z',
            },
          },
        ],
        socketMessages: {
          '4a2e45fc-c3d9-4429-8194-e7be165c9d3c': [
            {
              id: 'c882f18c-8f07-4e21-9681-00d5308dce7a',
              timestampISO: '2025-08-30T20:41:19.061Z',
              endpoints: { source: 'client', destination: 'server' },
              payload: '{"type":"EchoRequest","payload":{"message":"fr"}}',
            },
            {
              id: 'ad9f580b-f93f-47d8-8ee8-3cd4943314bd',
              timestampISO: '2025-08-30T20:41:19.076Z',
              endpoints: { source: 'server', destination: 'client' },
              payload: '{"type":"EchoResponse","payload":{"message":"fr"}}',
            },
          ],
        },
        selectedSocket: { id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c' },
      };

      const connectingPacket: SocketDetailsPacket = {
        type: 'SocketDetailsPacket',
        payload: {
          socket: {
            id: '661d82ca-23d2-4d1b-b069-be5ff140db1f',
            url: 'ws://localhost:6844/',
            status: 'CONNECTING',
            isPaused: false,
          },
        },
      };

      expect(panelReducer(startState, connectingPacket)).toEqual({
        sockets: [
          {
            id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c',
            url: 'ws://localhost:6844/',
            status: 'CLOSED',
            isPaused: false,
            closeDetails: {
              code: 1000,
              reason: '',
              wasClean: true,
              timestampISO: '2025-08-30T20:41:20.000Z',
            },
          },
          {
            id: '661d82ca-23d2-4d1b-b069-be5ff140db1f',
            url: 'ws://localhost:6844/',
            status: 'CONNECTING',
            isPaused: false,
          },
        ],
        socketMessages: {
          '4a2e45fc-c3d9-4429-8194-e7be165c9d3c': [
            {
              id: 'c882f18c-8f07-4e21-9681-00d5308dce7a',
              timestampISO: '2025-08-30T20:41:19.061Z',
              endpoints: { source: 'client', destination: 'server' },
              payload: '{"type":"EchoRequest","payload":{"message":"fr"}}',
            },
            {
              id: 'ad9f580b-f93f-47d8-8ee8-3cd4943314bd',
              timestampISO: '2025-08-30T20:41:19.076Z',
              endpoints: { source: 'server', destination: 'client' },
              payload: '{"type":"EchoResponse","payload":{"message":"fr"}}',
            },
          ],
        },
        selectedSocket: { id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c' },
      });
    });
  });

  describe('SELECT_SOCKET', () => {
    it('can select initial socket', () => {
      const state: PanelState = {
        sockets: [
          {
            id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
        ],
        socketMessages: {},
      };

      const action: SelectSocketAction = {
        type: 'SELECT_SOCKET',
        payload: { socketId: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c' },
      };

      expect(panelReducer(state, action)).toEqual({
        sockets: [
          {
            id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
        ],
        socketMessages: {},
        selectedSocket: { id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c' },
      });
    });
    it('can change the selected socket', () => {
      const state: PanelState = {
        sockets: [
          {
            id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c',
            url: 'ws://localhost:6844/',
            status: 'CLOSED',
            isPaused: false,
            closeDetails: {
              code: 1000,
              reason: '',
              wasClean: true,
              timestampISO: '2025-08-30T20:41:20.000Z',
            },
          },
          {
            id: '661d82ca-23d2-4d1b-b069-be5ff140db1f',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
        ],
        socketMessages: {
          '4a2e45fc-c3d9-4429-8194-e7be165c9d3c': [
            {
              id: 'c882f18c-8f07-4e21-9681-00d5308dce7a',
              timestampISO: '2025-08-30T20:41:19.061Z',
              endpoints: { source: 'client', destination: 'server' },
              payload: '{"type":"EchoRequest","payload":{"message":"fr"}}',
            },
            {
              id: 'ad9f580b-f93f-47d8-8ee8-3cd4943314bd',
              timestampISO: '2025-08-30T20:41:19.076Z',
              endpoints: { source: 'server', destination: 'client' },
              payload: '{"type":"EchoResponse","payload":{"message":"fr"}}',
            },
          ],
        },
        selectedSocket: { id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c' },
      };
      const selectNextSocket: SelectSocketAction = {
        type: 'SELECT_SOCKET',
        payload: { socketId: '661d82ca-23d2-4d1b-b069-be5ff140db1f' },
      };
      expect(panelReducer(state, selectNextSocket)).toEqual({
        sockets: [
          {
            id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c',
            url: 'ws://localhost:6844/',
            status: 'CLOSED',
            isPaused: false,
            closeDetails: {
              code: 1000,
              reason: '',
              wasClean: true,
              timestampISO: '2025-08-30T20:41:20.000Z',
            },
          },
          {
            id: '661d82ca-23d2-4d1b-b069-be5ff140db1f',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
        ],
        socketMessages: {
          '4a2e45fc-c3d9-4429-8194-e7be165c9d3c': [
            {
              id: 'c882f18c-8f07-4e21-9681-00d5308dce7a',
              timestampISO: '2025-08-30T20:41:19.061Z',
              endpoints: { source: 'client', destination: 'server' },
              payload: '{"type":"EchoRequest","payload":{"message":"fr"}}',
            },
            {
              id: 'ad9f580b-f93f-47d8-8ee8-3cd4943314bd',
              timestampISO: '2025-08-30T20:41:19.076Z',
              endpoints: { source: 'server', destination: 'client' },
              payload: '{"type":"EchoResponse","payload":{"message":"fr"}}',
            },
          ],
        },
        selectedSocket: { id: '661d82ca-23d2-4d1b-b069-be5ff140db1f' },
      });
    });
  });

  describe('SocketMessagePacket', () => {
    it('two messages arrive in a row', () => {
      const state0: PanelState = {
        sockets: [
          {
            id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
        ],
        socketMessages: {},
        selectedSocket: { id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c' },
      };

      // first message arrives
      const firstMessageAction: SocketMessagePacket = {
        type: 'SocketMessagePacket',
        payload: {
          socket: {
            id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
          message: {
            id: 'c882f18c-8f07-4e21-9681-00d5308dce7a',
            timestampISO: '2025-08-30T20:41:19.061Z',
            endpoints: { source: 'client', destination: 'server' },
            payload: '{"type":"EchoRequest","payload":{"message":"fr"}}',
          },
        },
      };

      const state1 = panelReducer(state0, firstMessageAction);

      expect(state1).toEqual({
        sockets: [
          {
            id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
        ],
        socketMessages: {
          '4a2e45fc-c3d9-4429-8194-e7be165c9d3c': [
            {
              id: 'c882f18c-8f07-4e21-9681-00d5308dce7a',
              timestampISO: '2025-08-30T20:41:19.061Z',
              endpoints: { source: 'client', destination: 'server' },
              payload: '{"type":"EchoRequest","payload":{"message":"fr"}}',
            },
          ],
        },
        selectedSocket: { id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c' },
      });

      // second message arrives
      const secondMessageAction: SocketMessagePacket = {
        type: 'SocketMessagePacket',
        payload: {
          socket: {
            id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
          message: {
            id: 'ad9f580b-f93f-47d8-8ee8-3cd4943314bd',
            timestampISO: '2025-08-30T20:41:19.076Z',
            endpoints: { source: 'server', destination: 'client' },
            payload: '{"type":"EchoResponse","payload":{"message":"fr"}}',
          },
        },
      };

      const state2 = panelReducer(state1, secondMessageAction);

      expect(state2).toEqual({
        sockets: [
          {
            id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
        ],
        socketMessages: {
          '4a2e45fc-c3d9-4429-8194-e7be165c9d3c': [
            {
              id: 'c882f18c-8f07-4e21-9681-00d5308dce7a',
              timestampISO: '2025-08-30T20:41:19.061Z',
              endpoints: { source: 'client', destination: 'server' },
              payload: '{"type":"EchoRequest","payload":{"message":"fr"}}',
            },
            {
              id: 'ad9f580b-f93f-47d8-8ee8-3cd4943314bd',
              timestampISO: '2025-08-30T20:41:19.076Z',
              endpoints: { source: 'server', destination: 'client' },
              payload: '{"type":"EchoResponse","payload":{"message":"fr"}}',
            },
          ],
        },
        selectedSocket: { id: '4a2e45fc-c3d9-4429-8194-e7be165c9d3c' },
      });
    });

    it('ignores duplicate messages with the same ID', () => {
      const initialState: PanelState = {
        sockets: [
          {
            id: 'TEST_SOCKET_ID',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
        ],
        socketMessages: {
          TEST_SOCKET_ID: [
            {
              id: 'ORIGINAL_MESSAGE_ID',
              timestampISO: '2025-08-30T20:41:19.061Z',
              endpoints: { source: 'client', destination: 'server' },
              payload: '{"type":"EchoRequest","payload":{"message":"original"}}',
            },
          ],
        },
        selectedSocket: { id: 'TEST_SOCKET_ID' },
      };

      const duplicateMessageAction: SocketMessagePacket = {
        type: 'SocketMessagePacket',
        payload: {
          socket: {
            id: 'TEST_SOCKET_ID',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
          message: {
            id: 'ORIGINAL_MESSAGE_ID', // Same ID as existing message
            timestampISO: '2025-08-30T20:41:20.000Z',
            endpoints: { source: 'client', destination: 'server' },
            payload: '{"type":"EchoRequest","payload":{"message":"duplicate"}}',
          },
        },
      };

      const resultState = panelReducer(initialState, duplicateMessageAction);

      expect(resultState).toEqual(initialState);
    });

    describe('if a socket message arrives on a socket that is not stored in the sockets field', () => {
      /**
       * This covers the scenario where
       * 1. host page connects to a websocket
       * 2. devtools panel opens (i.e. panel not open when socket connects)
       * 3. message arrives on the websocket
       *
       * In this scenario, we will NOT show the websocket or the message, which
       * keeps parity with chrome devtools
       */
      it('the socket is not added to socketMessages but the message is stored', () => {
        const startingState: PanelState = {
          sockets: [],
          socketMessages: {},
        };
        const action: PanelAction = {
          type: 'SocketMessagePacket',
          payload: {
            socket: {
              id: 'TEST_SOCKET_ID',
              url: 'ws://localhost:6844/',
              status: 'OPEN',
              isPaused: false,
            },
            message: {
              id: 'TEST_MESSAGE_ID',
              timestampISO: '2025-08-30T21:55:05.802Z',
              endpoints: { source: 'client', destination: 'server' },
              payload: '{"type":"EchoRequest","payload":{"message":"hi"}}',
            },
          },
        };

        const nextState = panelReducer(startingState, action);

        expect(nextState.sockets.length).toBe(0);
      });
    });
  });

  describe('SELECT_MESSAGE', () => {
    it('selects and clears a message ID on the selected socket', () => {
      const startState: PanelState = {
        sockets: [{ id: 'SOCKET_1', url: 'ws://localhost:1234/', status: 'OPEN', isPaused: false }],
        socketMessages: {},
        selectedSocket: { id: 'SOCKET_1' },
      };

      const selectedState = panelReducer(startState, {
        type: 'SELECT_MESSAGE',
        payload: { messageId: 'MSG_1' },
      });
      expect(selectedState.selectedSocket?.selectedMessageId).toBe('MSG_1');

      const clearedState = panelReducer(selectedState, {
        type: 'SELECT_MESSAGE',
        payload: { messageId: undefined },
      });
      expect(clearedState.selectedSocket?.selectedMessageId).toBeUndefined();
    });
  });

  describe('CLEAR_SELECTED_SOCKET_MESSAGES', () => {
    it("clears all of the selected socket's messages", () => {
      const SOCKET_ID = 'SOCKET_1';
      const OTHER_SOCKET_ID = 'SOCKET_2';

      const startState: PanelState = {
        sockets: [
          { id: SOCKET_ID, url: 'ws://localhost:1234/', status: 'OPEN', isPaused: false },
          { id: OTHER_SOCKET_ID, url: 'ws://localhost:5678/', status: 'OPEN', isPaused: false },
        ],
        socketMessages: {
          [SOCKET_ID]: [
            {
              id: 'MSG_1',
              timestampISO: '2025-08-30T20:41:19.061Z',
              endpoints: { source: 'client', destination: 'server' },
              payload: 'm1',
            },
          ],
          [OTHER_SOCKET_ID]: [
            {
              id: 'MSG_2',
              timestampISO: '2025-08-30T20:41:20.000Z',
              endpoints: { source: 'server', destination: 'client' },
              payload: 'm2',
            },
          ],
        },
        selectedSocket: { id: SOCKET_ID },
      };

      const action: PanelAction = { type: 'CLEAR_SELECTED_SOCKET_MESSAGES' };
      const nextState = panelReducer(startState, action);

      expect(nextState.socketMessages[SOCKET_ID]).toEqual([]);
      // ensure other sockets are unaffected
      expect(nextState.socketMessages[OTHER_SOCKET_ID]).toEqual(
        startState.socketMessages[OTHER_SOCKET_ID],
      );
    });

    it('clears the selectedMessageId if it exists', () => {
      const SOCKET_ID = 'SOCKET_1';

      const startState: PanelState = {
        sockets: [{ id: SOCKET_ID, url: 'ws://localhost:1234/', status: 'OPEN', isPaused: false }],
        socketMessages: {
          [SOCKET_ID]: [
            {
              id: 'MSG_1',
              timestampISO: '2025-08-30T20:41:19.061Z',
              endpoints: { source: 'client', destination: 'server' },
              payload: 'm1',
            },
          ],
        },
        selectedSocket: { id: SOCKET_ID, selectedMessageId: 'MSG_1' },
      };

      const action: PanelAction = { type: 'CLEAR_SELECTED_SOCKET_MESSAGES' };
      const nextState = panelReducer(startState, action);

      expect(nextState.selectedSocket!.selectedMessageId).toBeUndefined();
    });

    it('does not mutate the previous state', () => {
      const SOCKET_ID = 'SOCKET_1';

      const startState: PanelState = {
        sockets: [{ id: SOCKET_ID, url: 'ws://localhost:1234/', status: 'OPEN', isPaused: false }],
        socketMessages: {
          [SOCKET_ID]: [
            {
              id: 'MSG_1',
              timestampISO: '2025-08-30T20:41:19.061Z',
              endpoints: { source: 'client', destination: 'server' },
              payload: 'm1',
            },
          ],
        },
        selectedSocket: { id: SOCKET_ID, selectedMessageId: 'MSG_1' },
      };

      const action: PanelAction = { type: 'CLEAR_SELECTED_SOCKET_MESSAGES' };
      const startStateSelectedMessageId = startState.selectedSocket?.selectedMessageId;
      panelReducer(startState, action);

      expect(startState.selectedSocket?.selectedMessageId).toBe(startStateSelectedMessageId);
    });
  });

  describe('autoscroll', () => {
    it('sets unseenCustomMessageId if a custom message arrives on the selected socket', () => {
      const startState: PanelState = {
        sockets: [
          {
            id: 'AN_EXCELLENT_SOCKET',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
        ],
        socketMessages: {
          AN_EXCELLENT_SOCKET: [
            {
              id: 'FIRST_MESSAGE_ID',
              timestampISO: '2025-09-26T01:12:58.810Z',
              endpoints: { source: 'server', destination: 'client' },
              payload: 'message: 16',
            },
            {
              id: 'SECOND_MESSAGE_ID',
              timestampISO: '2025-09-26T01:12:58.821Z',
              endpoints: { source: 'server', destination: 'client' },
              payload: 'message: 17',
            },
          ],
        },
        selectedSocket: { id: 'AN_EXCELLENT_SOCKET' },
      };

      const customMessageAction: SocketMessagePacket = {
        type: 'SocketMessagePacket',
        payload: {
          socket: {
            id: 'AN_EXCELLENT_SOCKET',
            url: 'ws://localhost:6844/',
            status: 'OPEN',
            isPaused: false,
          },
          message: {
            id: 'CUSTOM_MESSAGE_ID',
            timestampISO: '2025-09-26T01:13:30.907Z',
            endpoints: { source: 'chrome_extension', destination: 'client' },
            payload: 'CUSTOM_MESSAGE',
          },
        },
      };

      // custom message arrives
      const nextState = panelReducer(startState, customMessageAction);
      expect(nextState.selectedSocket).toEqual({
        id: 'AN_EXCELLENT_SOCKET',
        unseenCustomMessageId: 'CUSTOM_MESSAGE_ID',
      });
      const messageIds = nextState.socketMessages['AN_EXCELLENT_SOCKET']?.map((m) => m.id);
      expect(messageIds).toEqual(['FIRST_MESSAGE_ID', 'SECOND_MESSAGE_ID', 'CUSTOM_MESSAGE_ID']);

      // message table acknowledges unseen custom message
      const finalState = panelReducer(nextState, { type: 'CLEAR_UNSEEN_CUSTOM_MESSAGE_ID' });
      expect(finalState.selectedSocket).toEqual({
        id: 'AN_EXCELLENT_SOCKET',
        unseenCustomMessageId: undefined,
      });
    });
  });
});
