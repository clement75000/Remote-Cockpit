import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { AirportMapService, PairingService } from '@remote-cockpit/application';
import { geoPoint } from '@remote-cockpit/domain';
import { parseIcao, type AirportDataError } from '@remote-cockpit/maps';
import type { AirportResponse, NearestAirportResponse } from '@remote-cockpit/shared';
import { requireDevice } from './auth';
import { sendProblem } from './problem';

export interface AirportRoutesOptions {
  readonly airports: AirportMapService | null;
  readonly pairing: PairingService;
}

const nearestQuery = z.object({ lat: z.coerce.number(), lon: z.coerce.number() });

export function sendDataError(reply: FastifyReply, error: AirportDataError): FastifyReply {
  switch (error.kind) {
    case 'notFound':
      return sendProblem(
        reply,
        404,
        'AIRPORT_NOT_FOUND',
        'Airport not found',
        `No airport data for ${error.icao}.`,
      );
    case 'unavailable':
      return sendProblem(
        reply,
        503,
        'AIRPORT_DATA_UNAVAILABLE',
        'Airport data unavailable',
        error.reason,
      );
    case 'invalidData':
      return sendProblem(
        reply,
        502,
        'AIRPORT_DATA_INVALID',
        'Airport data provider error',
        error.reason,
      );
  }
}

/** Airport layouts (FR-NAV-03, docs/architecture/11-api-design.md). Requires pairing. */
export const airportRoutes: FastifyPluginAsync<AirportRoutesOptions> = (server, options) => {
  server.addHook('onRequest', requireDevice(options.pairing));

  server.get('/airports/nearest', async (request, reply) => {
    const query = nearestQuery.safeParse(request.query);
    const point = query.success ? geoPoint(query.data.lat, query.data.lon) : null;
    if (!point?.ok)
      return sendProblem(
        reply,
        400,
        'INVALID_POSITION',
        'Invalid position',
        'lat and lon must be WGS84 degrees.',
      );
    if (!options.airports) return { airport: null } satisfies NearestAirportResponse;
    const nearest = await options.airports.findNearest(point.value);
    if (!nearest.ok) return sendDataError(reply, nearest.error);
    const body: NearestAirportResponse = {
      airport: nearest.value && {
        icao: nearest.value.icao,
        name: nearest.value.name,
        reference: nearest.value.reference,
        distanceM: Math.round(nearest.value.distanceM),
      },
    };
    return body;
  });

  server.get<{ Params: { icao: string } }>('/airports/:icao', async (request, reply) => {
    const icao = parseIcao(request.params.icao);
    if (!icao.ok)
      return sendProblem(
        reply,
        400,
        'INVALID_ICAO',
        'Invalid ICAO code',
        'Use a four-character ICAO code, e.g. LFPG.',
      );
    if (!options.airports) return sendDataError(reply, { kind: 'notFound', icao: icao.value });
    const result = await options.airports.getAirport(icao.value);
    if (!result.ok) return sendDataError(reply, result.error);
    // The server caches airports and the tablet keeps them in React Query: no HTTP caching, so a
    // change of data source (mock → real) is visible at the next request.
    void reply.header('cache-control', 'no-cache');
    const body: Omit<AirportResponse, 'airport'> & { airport: typeof result.value.airport } = {
      airport: result.value.airport,
      stale: result.value.stale,
    };
    return body;
  });

  return Promise.resolve();
};
