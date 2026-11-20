import type { FastifyPluginAsync } from 'fastify';
import type { SystemHealth } from '@remote-cockpit/application';
import { healthResponseSchema, type HealthResponse } from '@remote-cockpit/shared';

export interface HealthRoutesOptions {
  readonly getSystemHealth: () => SystemHealth;
}

/** `GET /api/v1/health`: process and simulator-provider health (docs/architecture/11-api-design.md). */
export const healthRoutes: FastifyPluginAsync<HealthRoutesOptions> = (server, options) => {
  server.get('/health', (): HealthResponse =>
    healthResponseSchema.parse(options.getSystemHealth()),
  );
  return Promise.resolve();
};
