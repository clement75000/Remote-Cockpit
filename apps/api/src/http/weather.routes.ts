import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  MAX_METAR_STATIONS,
  type PairingService,
  type WeatherService,
} from '@remote-cockpit/application';
import { STATION_PATTERN, type MetarResponse } from '@remote-cockpit/shared';
import { requireDevice } from './auth';
import { sendProblem } from './problem';

export interface WeatherRoutesOptions {
  /** `null` with `RC_WEATHER=none`. */
  readonly weather: WeatherService | null;
  readonly pairing: PairingService;
}

const metarQuery = z.object({
  ids: z
    .string()
    .transform((value) =>
      value
        .split(',')
        .map((id) => id.trim().toUpperCase())
        .filter(Boolean),
    )
    .pipe(z.array(z.string().regex(STATION_PATTERN)).min(1).max(MAX_METAR_STATIONS)),
});

/** Live METARs (FR-OPS-10, METAR part). Requires pairing. */
export const weatherRoutes: FastifyPluginAsync<WeatherRoutesOptions> = (server, options) => {
  server.addHook('onRequest', requireDevice(options.pairing));

  server.get('/weather/metar', async (request, reply) => {
    const query = metarQuery.safeParse(request.query);
    if (!query.success)
      return sendProblem(
        reply,
        400,
        'INVALID_STATION',
        'Invalid stations',
        `ids must list 1 to ${String(MAX_METAR_STATIONS)} ICAO station codes, comma-separated.`,
      );
    if (!options.weather)
      return sendProblem(
        reply,
        503,
        'WEATHER_DISABLED',
        'Weather disabled',
        'The server runs with RC_WEATHER=none.',
      );
    const result = await options.weather.metars(query.data.ids);
    if (!result.ok)
      return sendProblem(
        reply,
        503,
        'WEATHER_UNAVAILABLE',
        'Weather unavailable',
        result.error.reason,
      );
    const response: MetarResponse = {
      reports: result.value.map((report) => ({
        station: report.station,
        raw: report.raw,
        fetchedAt: report.fetchedAt,
        metar: report.metar
          ? {
              ...report.metar,
              weather: [...report.metar.weather],
              clouds: report.metar.clouds.map((layer) => ({ ...layer })),
            }
          : null,
      })),
    };
    return response;
  });

  return Promise.resolve();
};
