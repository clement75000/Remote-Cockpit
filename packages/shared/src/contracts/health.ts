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

/** `GET /api/v1/health` response. */
export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  version: z.string(),
  uptimeSeconds: z.number().nonnegative(),
  simulator: z.object({
    provider: providerIdSchema,
    connection: connectionStatusSchema,
  }),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
