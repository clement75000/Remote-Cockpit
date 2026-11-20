import { z } from 'zod';

/**
 * Airport layout contract (`GET /api/v1/airports/:icao`). Mirrors the `Airport` model of
 * `@remote-cockpit/maps`; a contract test asserts that a built airport parses with this schema.
 * Coordinates are WGS84 degrees; lengths carry their unit in the field name.
 */
const point = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });
const line = z.array(point);

const runwayEndSchema = z.object({
  designator: z.string(),
  threshold: point,
  headingTrue: z.number(),
});

export const airportDtoSchema = z.object({
  icao: z.string(),
  iata: z.string().nullable(),
  name: z.string(),
  reference: point,
  elevationFt: z.number().nullable(),
  runways: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      ends: z.tuple([runwayEndSchema, runwayEndSchema]),
      centerline: line,
      widthM: z.number().positive(),
      lengthM: z.number().nonnegative(),
      surface: z.string().nullable(),
    }),
  ),
  taxiways: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['taxiway', 'taxilane']),
      name: z.string().nullable(),
      centerline: line,
      widthM: z.number().positive(),
    }),
  ),
  areas: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['apron', 'terminal']),
      name: z.string().nullable(),
      outline: line,
    }),
  ),
  stands: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['stand', 'gate']),
      name: z.string().nullable(),
      position: point,
    }),
  ),
  holdingPoints: z.array(
    z.object({
      id: z.string(),
      name: z.string().nullable(),
      position: point,
      runway: z.string().nullable(),
    }),
  ),
  hotspots: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      position: point,
      description: z.string().nullable(),
    }),
  ),
  source: z.object({ provider: z.string(), attribution: z.string(), fetchedAt: z.number() }),
  quality: z.object({
    unnamedTaxiways: z.number().int().nonnegative(),
    taxiGraphComponents: z.number().int().nonnegative(),
    largestComponentShare: z.number().min(0).max(1),
    warnings: z.array(z.string()),
  }),
});
export type AirportDto = z.infer<typeof airportDtoSchema>;

/** `GET /api/v1/airports/:icao`. `stale` = served from an expired cache (provider down). */
export const airportResponseSchema = z.object({ airport: airportDtoSchema, stale: z.boolean() });
export type AirportResponse = z.infer<typeof airportResponseSchema>;

/** `GET /api/v1/airports/nearest?lat=&lon=`. `airport: null` = none within range. */
export const nearestAirportResponseSchema = z.object({
  airport: z
    .object({
      icao: z.string(),
      name: z.string(),
      reference: point,
      distanceM: z.number().nonnegative(),
    })
    .nullable(),
});
export type NearestAirportResponse = z.infer<typeof nearestAirportResponseSchema>;
