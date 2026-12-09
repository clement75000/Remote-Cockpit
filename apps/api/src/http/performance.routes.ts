import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import type { IAircraftStateService } from '@remote-cockpit/application';
import type { AircraftTypeId } from '@remote-cockpit/domain';
import { computeLandingDto, computeTakeoffDto } from '@remote-cockpit/performance';
import { landingRequestSchema, takeoffRequestSchema } from '@remote-cockpit/shared';
import { computeForAircraft, parseOr400 } from './problem';

export interface PerformanceRoutesOptions {
  readonly aircraftState: IAircraftStateService;
}

const INPUTS_HELP =
  'Give the weight (kg), the flaps, the runway (length m, true heading, elevation ft, slope %, RWYCC 6-1) and the weather (true wind, kt, OAT °C, QNH hPa).';

/**
 * Takeoff and landing performance (Phase 11, ADR-0018), advisory and for simulation use only.
 * The web client computes the same results locally with the pure performance package; these
 * endpoints serve other clients and checks.
 */
export const performanceRoutes: FastifyPluginAsync<PerformanceRoutesOptions> = (
  server,
  options,
) => {
  const compute = <T>(
    reply: FastifyReply,
    requested: AircraftTypeId | undefined,
    run: (aircraftType: AircraftTypeId) => T | null,
  ) =>
    computeForAircraft(reply, options.aircraftState, requested, run, 'calculation', {
      code: 'NO_PERFORMANCE_DATA',
      title: 'No performance data',
      detail: (type) => `There is no takeoff and landing performance data for ${type}.`,
    });

  server.post('/performance/takeoff', (request, reply) => {
    const body = parseOr400(reply, takeoffRequestSchema, request.body, {
      title: 'Invalid takeoff inputs',
      detail: INPUTS_HELP,
    });
    return body
      ? compute(reply, body.aircraftType, (type) => computeTakeoffDto(body, type))
      : reply;
  });

  server.post('/performance/landing', (request, reply) => {
    const body = parseOr400(reply, landingRequestSchema, request.body, {
      title: 'Invalid landing inputs',
      detail: `${INPUTS_HELP} Add the braking (LO, MED, MAX).`,
    });
    return body
      ? compute(reply, body.aircraftType, (type) => computeLandingDto(body, type))
      : reply;
  });
  return Promise.resolve();
};
