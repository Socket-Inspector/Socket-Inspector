import { z } from 'zod';

export const SocketCloseDetailsSchema = z.object({
  code: z.number(),
  reason: z.string(),
  wasClean: z.boolean(),
  timestampISO: z.string(),
});
export type SocketCloseDetails = z.infer<typeof SocketCloseDetailsSchema>;

const SocketDetailsBaseSchema = z.object({
  id: z.string(),
  url: z.string(),
  isPaused: z.boolean(),
});
const SocketDetailsConnectingSchema = SocketDetailsBaseSchema.extend({
  status: z.literal('CONNECTING'),
});
const SocketDetailsOpenSchema = SocketDetailsBaseSchema.extend({
  status: z.literal('OPEN'),
});
const SocketDetailsClosedSchema = SocketDetailsBaseSchema.extend({
  status: z.literal('CLOSED'),
  closeDetails: SocketCloseDetailsSchema,
});
export const SocketDetailsSchema = z.discriminatedUnion('status', [
  SocketDetailsConnectingSchema,
  SocketDetailsOpenSchema,
  SocketDetailsClosedSchema,
]);
export type SocketDetails = z.infer<typeof SocketDetailsSchema>;

const SocketMessageEndpointsClientToServer = z.object({
  source: z.literal('client'),
  destination: z.literal('server'),
});
const SocketMessageEndpointsServerToClient = z.object({
  source: z.literal('server'),
  destination: z.literal('client'),
});
const SocketMessageEndpointsExt = z.object({
  source: z.literal('chrome_extension'),
  destination: z.enum(['client', 'server']),
});
export const SocketMessageEndpointsSchema = z.discriminatedUnion('source', [
  SocketMessageEndpointsClientToServer,
  SocketMessageEndpointsServerToClient,
  SocketMessageEndpointsExt,
]);
export type SocketMessageEndpoints = z.infer<typeof SocketMessageEndpointsSchema>;

export const SocketMessageSchema = z.object({
  id: z.string(),
  timestampISO: z.string(),
  endpoints: SocketMessageEndpointsSchema,
  payload: z.string(),
});
export type SocketMessage = z.infer<typeof SocketMessageSchema>;

export const UserInjectedSocketMessageSchema = z.object({
  socketId: z.string(),
  destination: z.enum(['client', 'server']),
  payload: z.string(),
});
export type UserInjectedSocketMessage = z.infer<typeof UserInjectedSocketMessageSchema>;
