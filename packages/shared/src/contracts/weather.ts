import { z } from 'zod';

/**
 * Weather contract (`GET /api/v1/weather/metar?ids=LFPG,EGLL`), live METARs (Phase 9).
 * Mirrors `Metar` of `@remote-cockpit/domain`; the raw report is always included.
 */
export const metarDtoSchema = z.object({
  station: z.string(),
  raw: z.string(),
  observedAt: z.number().nullable(),
  automated: z.boolean(),
  wind: z
    .object({
      directionDeg: z.number().nullable(),
      speedKt: z.number(),
      gustKt: z.number().nullable(),
      variableFromDeg: z.number().nullable(),
      variableToDeg: z.number().nullable(),
    })
    .nullable(),
  visibility: z.object({ meters: z.number(), orMore: z.boolean() }).nullable(),
  cavok: z.boolean(),
  weather: z.array(z.string()),
  clouds: z.array(
    z.object({
      cover: z.enum(['FEW', 'SCT', 'BKN', 'OVC', 'VV']),
      baseFt: z.number().nullable(),
      convective: z.enum(['CB', 'TCU']).nullable(),
    }),
  ),
  temperatureC: z.number().nullable(),
  dewpointC: z.number().nullable(),
  qnhHpa: z.number().nullable(),
  altimeterInHg: z.number().nullable(),
  ceilingFt: z.number().nullable(),
  flightCategory: z.enum(['VFR', 'MVFR', 'IFR', 'LIFR']).nullable(),
  trend: z.string().nullable(),
});
export type MetarDto = z.infer<typeof metarDtoSchema>;

export const metarReportDtoSchema = z.object({
  station: z.string(),
  /** `null`: the station has no current report. */
  raw: z.string().nullable(),
  /** `null`: no report, or not decodable (show the raw text). */
  metar: metarDtoSchema.nullable(),
  fetchedAt: z.number(),
});
export type MetarReportDto = z.infer<typeof metarReportDtoSchema>;

export const metarResponseSchema = z.object({ reports: z.array(metarReportDtoSchema) });
export type MetarResponse = z.infer<typeof metarResponseSchema>;

/** ICAO station identifiers, comma-separated (`LFPG,EGLL`). */
export const STATION_PATTERN = /^[A-Z][A-Z0-9]{3}$/;
