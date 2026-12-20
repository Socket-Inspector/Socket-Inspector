import { z } from 'zod';
import {
  SocketDetailsSchema,
  SocketMessageSchema,
  UserInjectedSocketMessageSchema,
} from '@/domain/socket';

export const SocketDetailsPacketSchema = z.object({
  type: z.literal('SocketDetailsPacket'),
  payload: z.object({
    socket: SocketDetailsSchema,
  }),
});
export type SocketDetailsPacket = z.infer<typeof SocketDetailsPacketSchema>;

export const SocketMessagePacketSchema = z.object({
  type: z.literal('SocketMessagePacket'),
  payload: z.object({
    socket: SocketDetailsSchema,
    message: SocketMessageSchema,
  }),
});
export type SocketMessagePacket = z.infer<typeof SocketMessagePacketSchema>;

export const UserInjectedSocketMessagePacketSchema = z.object({
  type: z.literal('UserInjectedSocketMessagePacket'),
  payload: z.object({
    message: UserInjectedSocketMessageSchema,
  }),
});
export type UserInjectedSocketMessagePacket = z.infer<typeof UserInjectedSocketMessagePacketSchema>;

export const DebuggingPacketSchema = z.object({
  type: z.literal('DebuggingPacket'),
  payload: z.object({
    message: z.string(),
  }),
});
export type DebuggingPacket = z.infer<typeof DebuggingPacketSchema>;

export const ClearDevtoolsStatePacketSchema = z.object({
  type: z.literal('ClearDevtoolsStatePacket'),
});
export type ClearDevtoolsStatePacket = z.infer<typeof ClearDevtoolsStatePacketSchema>;

export const PauseSocketPacketSchema = z.object({
  type: z.literal('PauseSocketPacket'),
  payload: z.object({
    socketId: z.string(),
  }),
});
export type PauseSocketPacket = z.infer<typeof PauseSocketPacketSchema>;

export const ResumeSocketPacketSchema = z.object({
  type: z.literal('ResumeSocketPacket'),
  payload: z.object({
    socketId: z.string(),
  }),
});
export type ResumeSocketPacket = z.infer<typeof ResumeSocketPacketSchema>;

export const CloseConnectionPacketSchema = z.object({
  type: z.literal('CloseConnectionPacket'),
  payload: z.object({
    socketId: z.string(),
    code: z.number().optional(),
    reason: z.string().optional(),
  }),
});
export type CloseConnectionPacket = z.infer<typeof CloseConnectionPacketSchema>;

export const DetectedSocketIOPacketSchema = z.object({
  type: z.literal('DetectedSocketIOPacket'),
  payload: z.object({
    socketId: z.string(),
  }),
});
export type DetectedSocketIOPacket = z.infer<typeof DetectedSocketIOPacketSchema>;

/** Union of all Packet Types */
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
export type Packet = z.infer<typeof PacketSchema>;

export const isPacket = (value: unknown): value is Packet => {
  return PacketSchema.safeParse(value).success;
};
