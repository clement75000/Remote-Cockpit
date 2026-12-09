import type { FastifyPluginAsync } from 'fastify';
import type { ResolveTaxiRoute } from '@remote-cockpit/application';
import { describeTaxiParseError, describeTaxiRouteError, parseIcao } from '@remote-cockpit/maps';
import { taxiRouteRequestSchema } from '@remote-cockpit/shared';
import { sendDataError } from './airport.routes';
import { parseOr400, sendInvalidIcao, sendProblem } from './problem';

export interface TaxiRoutesOptions {
  /** `null` when airport data is disabled. */
  readonly resolveTaxiRoute: ResolveTaxiRoute | null;
}

/** Taxi assistant (FR-NAV-05/06): resolves a typed clearance into a route. Requires pairing. */
export const taxiRoutes: FastifyPluginAsync<TaxiRoutesOptions> = (server, options) => {
  server.post<{ Params: { icao: string } }>(
    '/airports/:icao/taxi-route',
    async (request, reply) => {
      const icao = parseIcao(request.params.icao);
      if (!icao.ok) return sendInvalidIcao(reply);
      const body = parseOr400(reply, taxiRouteRequestSchema, request.body, {
        title: 'Invalid taxi route request',
      });
      if (!body) return reply;
      if (!options.resolveTaxiRoute)
        return sendDataError(reply, { kind: 'notFound', icao: icao.value });

      const result = await options.resolveTaxiRoute(icao.value, body.instruction, body.from);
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
