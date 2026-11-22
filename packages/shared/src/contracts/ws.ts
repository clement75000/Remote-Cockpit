import { z } from 'zod';

/** WebSocket protocol version. Bump on breaking envelope changes (docs/architecture/11-api-design.md). */
export const WS_PROTOCOL_VERSION = 1;

/** Close code sent when the first message is not a valid `auth` (4000-4999 are app-defined). */
export const WS_CLOSE_UNAUTHORIZED = 4401;

export const channelSchema = z.enum([
  'simulator.connection',
  'aircraft.identity',
  'aircraft.position',
  'aircraft.systems',
  'aircraft.autoflight',
  'aircraft.load',
  'commands',
  'taxi.progress',
  'flightPlan',
  'flightPlan.progress',
  'vnav',
  'vnav.status',
  'traffic',
  'checklist',
  'network',
  'cameraShortcuts',
]);
export type Channel = z.infer<typeof channelSchema>;

const version = z.literal(WS_PROTOCOL_VERSION);

export const clientMessageSchema = z.discriminatedUnion('kind', [
  /** Must be the first message on every connection. Browsers cannot set WS headers. */
  z.object({ v: version, kind: z.literal('auth'), token: z.string().min(1).max(256) }),
  z.object({ v: version, kind: z.literal('subscribe'), channels: z.array(channelSchema).min(1) }),
  z.object({ v: version, kind: z.literal('unsubscribe'), channels: z.array(channelSchema).min(1) }),
  z.object({ v: version, kind: z.literal('ping'), id: z.string().min(1).max(64) }),
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;

export const serverMessageSchema = z.discriminatedUnion('kind', [
  z.object({ v: version, kind: z.literal('ready'), deviceId: z.string() }),
  z.object({
    v: version,
    kind: z.literal('event'),
    channel: channelSchema,
    seq: z.number().int().nonnegative(),
    at: z.iso.datetime(),
    payload: z.unknown(),
  }),
  z.object({
    v: version,
    kind: z.literal('snapshot'),
    channel: channelSchema,
    payload: z.unknown(),
  }),
  z.object({ v: version, kind: z.literal('pong'), id: z.string() }),
  z.object({ v: version, kind: z.literal('error'), code: z.string(), message: z.string() }),
]);
export type ServerMessage = z.infer<typeof serverMessageSchema>;
