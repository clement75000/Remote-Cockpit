import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import type {
  FlightPlanImportError,
  FlightPlanService,
  PairingService,
} from '@remote-cockpit/application';
import { planFileImportRequestSchema, simBriefImportRequestSchema } from '@remote-cockpit/shared';
import { requireDevice } from './auth';
import { sendProblem } from './problem';

export interface FlightPlanRoutesOptions {
  readonly flightPlans: FlightPlanService;
  readonly pairing: PairingService;
}

function sendImportError(reply: FastifyReply, error: FlightPlanImportError): FastifyReply {
  switch (error.kind) {
    case 'unknownPilot':
      return sendProblem(
        reply,
        404,
        'SIMBRIEF_PILOT_NOT_FOUND',
        'SimBrief pilot not found',
        'Check the SimBrief username or pilot ID in your SimBrief account settings.',
      );
    case 'unavailable':
      return sendProblem(
        reply,
        503,
        'FLIGHT_PLAN_SOURCE_UNAVAILABLE',
        'Flight plan source unavailable',
        error.reason,
      );
    case 'invalidData':
      return sendProblem(
        reply,
        502,
        'FLIGHT_PLAN_SOURCE_INVALID',
        'Flight plan source error',
        error.reason,
      );
    case 'invalidPlanFile':
      return sendProblem(
        reply,
        422,
        'PLAN_FILE_INVALID',
        'Flight plan file not readable',
        error.reason,
      );
  }
}

/** Active flight plan (FR-NAV-09, docs/architecture/11-api-design.md). Requires pairing. */
export const flightPlanRoutes: FastifyPluginAsync<FlightPlanRoutesOptions> = async (
  server,
  options,
) => {
  server.addHook('onRequest', requireDevice(options.pairing));
  await options.flightPlans.ready();

  // The domain plan is the wire format (contract-tested against flightPlanResponseSchema).
  server.get('/flight-plan', () => ({
    plan: options.flightPlans.current(),
    fms: options.flightPlans.fmsLink(),
  }));

  server.post('/flight-plan/simbrief', async (request, reply) => {
    const body = simBriefImportRequestSchema.safeParse(request.body);
    if (!body.success)
      return sendProblem(
        reply,
        400,
        'INVALID_REQUEST',
        'Invalid SimBrief request',
        'Give a SimBrief username or numeric pilot ID.',
      );
    const result = await options.flightPlans.importSimBrief(body.data);
    return result.ok ? { plan: result.value } : sendImportError(reply, result.error);
  });

  server.post('/flight-plan/plan-file', async (request, reply) => {
    const body = planFileImportRequestSchema.safeParse(request.body);
    if (!body.success)
      return sendProblem(
        reply,
        400,
        'INVALID_REQUEST',
        'Invalid flight plan file request',
        body.error.issues[0]?.message,
      );
    const result = await options.flightPlans.importPlanFile(body.data.content);
    return result.ok ? { plan: result.value } : sendImportError(reply, result.error);
  });

  server.delete('/flight-plan', async (_request, reply) => {
    await options.flightPlans.clear();
    return reply.code(204).send();
  });
};
