import { z } from 'zod';

export const connectionStatusSchema = z.enum([
  'disconnected',
  'connecting',
  'connected',
  'degraded',
]);
export type ConnectionStatusDto = z.infer<typeof connectionStatusSchema>;

export const providerIdSchema = z.enum(['none', 'mock', 'test', 'simbridge']);
export type ProviderIdDto = z.infer<typeof providerIdSchema>;

export const simulatorVersionSchema = z.enum(['msfs2020', 'msfs2024', 'unknown']);

/** Simulator link status: part of `/health` and the `simulator.connection` WS channel. */
export const simulatorConnectionDtoSchema = z.object({
  provider: providerIdSchema,
  connection: connectionStatusSchema,
  transports: z.object({
    simbridge: connectionStatusSchema.optional(),
    simconnect: connectionStatusSchema.optional(),
  }),
  simulatorVersion: simulatorVersionSchema.nullable(),
});
export type SimulatorConnectionDto = z.infer<typeof simulatorConnectionDtoSchema>;

/** `GET /api/v1/health` response. Public: needs no device token. */
export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  version: z.string(),
  /** The commit the API was built from (`abc1234`, `abc1234-dirty`), or `unknown`. */
  commit: z.string(),
  uptimeSeconds: z.number().nonnegative(),
  simulator: simulatorConnectionDtoSchema,
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
