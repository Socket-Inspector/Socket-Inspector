import { z } from 'zod';
import {
  SocketDetailsSchema,
  SocketMessageSchema,
  UserInjectedSocketMessageSchema,
} from '@/domain/socket';

/***** Packet Schemas *****/
export const SocketDetailsPacketSchema = z.object({
  type: z.literal('SocketDetailsPacket'),
  payload: z.object({
    socket: SocketDetailsSchema,
  }),
});

export const SocketMessagePacketSchema = z.object({
  type: z.literal('SocketMessagePacket'),
  payload: z.object({
    socket: SocketDetailsSchema,
    message: SocketMessageSchema,
  }),
});

export const UserInjectedSocketMessagePacketSchema = z.object({
  type: z.literal('UserInjectedSocketMessagePacket'),
  payload: z.object({
    message: UserInjectedSocketMessageSchema,
  }),
});

export const DebuggingPacketSchema = z.object({
  type: z.literal('DebuggingPacket'),
  payload: z.object({
    message: z.string(),
  }),
});

export const ClearDevtoolsStatePacketSchema = z.object({
  type: z.literal('ClearDevtoolsStatePacket'),
});

export const PauseSocketPacketSchema = z.object({
  type: z.literal('PauseSocketPacket'),
  payload: z.object({
    socketId: z.string(),
  }),
});

export const ResumeSocketPacketSchema = z.object({
  type: z.literal('ResumeSocketPacket'),
  payload: z.object({
    socketId: z.string(),
  }),
});

export const CloseConnectionPacketSchema = z.object({
  type: z.literal('CloseConnectionPacket'),
  payload: z.object({
    socketId: z.string(),
    code: z.number().optional(),
    reason: z.string().optional(),
  }),
});

export const DetectedSocketIOPacketSchema = z.object({
  type: z.literal('DetectedSocketIOPacket'),
  payload: z.object({
    socketId: z.string(),
  }),
});

/***** Discriminated Union *****/
export const PacketSchema = z.discriminatedUnion('type', [
  SocketDetailsPacketSchema,
  SocketMessagePacketSchema,
  DebuggingPacketSchema,
  ClearDevtoolsStatePacketSchema,
  UserInjectedSocketMessagePacketSchema,
  PauseSocketPacketSchema,
  ResumeSocketPacketSchema,
  CloseConnectionPacketSchema,
  DetectedSocketIOPacketSchema,
]);
