import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import type { IAircraftStateService, PairingService } from '@remote-cockpit/application';
import type { AircraftTypeId } from '@remote-cockpit/domain';
import { computeLandingDto, computeTakeoffDto } from '@remote-cockpit/performance';
import { landingRequestSchema, takeoffRequestSchema } from '@remote-cockpit/shared';
import { requireDevice } from './auth';
import { sendProblem } from './problem';

export interface PerformanceRoutesOptions {
  readonly aircraftState: IAircraftStateService;
  readonly pairing: PairingService;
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
  server.addHook('onRequest', requireDevice(options.pairing));

  const resolve = <T>(
    reply: FastifyReply,
    requested: AircraftTypeId | undefined,
    compute: (aircraftType: AircraftTypeId) => T | null,
  ) => {
    const aircraftType = requested ?? options.aircraftState.detectedAircraft()?.identity.typeId;
    if (aircraftType === undefined)
      return sendProblem(
        reply,
        409,
        'NO_AIRCRAFT',
        'No aircraft',
        'No aircraft is detected: name the aircraft type of the calculation.',
      );
    return (
      compute(aircraftType) ??
      sendProblem(
        reply,
        404,
        'NO_PERFORMANCE_DATA',
        'No performance data',
        `There is no takeoff and landing performance data for ${aircraftType}.`,
      )
    );
  };

  server.post('/performance/takeoff', (request, reply) => {
    const body = takeoffRequestSchema.safeParse(request.body);
    if (!body.success)
      return sendProblem(reply, 400, 'INVALID_REQUEST', 'Invalid takeoff inputs', INPUTS_HELP);
    return resolve(reply, body.data.aircraftType, (type) => computeTakeoffDto(body.data, type));
  });

  server.post('/performance/landing', (request, reply) => {
    const body = landingRequestSchema.safeParse(request.body);
    if (!body.success)
      return sendProblem(
        reply,
        400,
        'INVALID_REQUEST',
        'Invalid landing inputs',
        `${INPUTS_HELP} Add the braking (LO, MED, MAX).`,
      );
    return resolve(reply, body.data.aircraftType, (type) => computeLandingDto(body.data, type));
  });
  return Promise.resolve();
};
