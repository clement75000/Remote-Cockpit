import type { FastifyPluginAsync } from 'fastify';
import type { PairingService, ResolveTaxiRoute } from '@remote-cockpit/application';
import { describeTaxiParseError, describeTaxiRouteError, parseIcao } from '@remote-cockpit/maps';
import { taxiRouteRequestSchema } from '@remote-cockpit/shared';
import { sendDataError } from './airport.routes';
import { requireDevice } from './auth';
import { sendProblem } from './problem';

export interface TaxiRoutesOptions {
  /** `null` when airport data is disabled. */
  readonly resolveTaxiRoute: ResolveTaxiRoute | null;
  readonly pairing: PairingService;
}

/** Taxi assistant (FR-NAV-05/06): resolves a typed clearance into a route. Requires pairing. */
export const taxiRoutes: FastifyPluginAsync<TaxiRoutesOptions> = (server, options) => {
  server.addHook('onRequest', requireDevice(options.pairing));

  server.post<{ Params: { icao: string } }>(
    '/airports/:icao/taxi-route',
    async (request, reply) => {
      const icao = parseIcao(request.params.icao);
      if (!icao.ok)
        return sendProblem(
          reply,
          400,
          'INVALID_ICAO',
          'Invalid ICAO code',
          'Use a four-character ICAO code, e.g. LFPG.',
        );
      const body = taxiRouteRequestSchema.safeParse(request.body);
      if (!body.success)
        return sendProblem(
          reply,
          400,
          'INVALID_REQUEST',
          'Invalid taxi route request',
          body.error.issues[0]?.message,
        );
      if (!options.resolveTaxiRoute)
        return sendDataError(reply, { kind: 'notFound', icao: icao.value });

      const result = await options.resolveTaxiRoute(
        icao.value,
        body.data.instruction,
        body.data.from,
      );
      if (result.ok) return { route: result.value };
      const failure = result.error;
      switch (failure.kind) {
        case 'airport':
          return sendDataError(reply, failure.error);
        case 'instruction':
          return sendProblem(
            reply,
            422,
            'TAXI_INSTRUCTION_INVALID',
            'Clearance not understood',
            describeTaxiParseError(failure.error),
          );
        case 'route':
          return sendProblem(
            reply,
            422,
            'TAXI_ROUTE_NOT_FOUND',
            'No route for this clearance',
            describeTaxiRouteError(failure.error),
          );
      }
    },
  );

  return Promise.resolve();
};
