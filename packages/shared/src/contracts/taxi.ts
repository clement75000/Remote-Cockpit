import { z } from 'zod';

/**
 * Taxi assistant contract (`POST /api/v1/airports/:icao/taxi-route`). Mirrors `TaxiRoute` of
 * `@remote-cockpit/maps`; a contract test asserts a resolved route parses with this schema.
 */
const point = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });

export const taxiRouteRequestSchema = z.object({
  instruction: z.string().trim().min(1).max(200),
  from: point,
});
export type TaxiRouteRequest = z.infer<typeof taxiRouteRequestSchema>;

const destinationSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('runway'), runway: z.string() }),
  z.object({ kind: z.literal('holdingPoint'), name: z.string(), runway: z.string().nullable() }),
  z.object({ kind: z.literal('stand'), name: z.string() }),
]);
const holdShortSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('runway'), runway: z.string() }),
  z.object({ kind: z.literal('taxiway'), name: z.string() }),
]);

export const taxiRouteDtoSchema = z.object({
  instruction: z.object({
    via: z.array(z.string()).min(1),
    destination: destinationSchema.nullable(),
    holdShort: holdShortSchema.nullable(),
    crossings: z.array(z.string()),
  }),
  readback: z.string(),
  path: z.array(point).min(1),
  legs: z.array(z.object({ name: z.string().nullable(), lengthM: z.number().nonnegative() })),
  lengthM: z.number().nonnegative(),
  limit: z.object({
    kind: z.enum(['holdShort', 'holdingPoint', 'stand']),
    label: z.string(),
    position: point,
    estimated: z.boolean(),
  }),
  runwayCrossings: z.array(
    z.object({
      runway: z.string(),
      position: point,
      alongM: z.number().nonnegative(),
      cleared: z.boolean(),
    }),
  ),
  warnings: z.array(z.string()),
});
export type TaxiRouteDto = z.infer<typeof taxiRouteDtoSchema>;

export const taxiRouteResponseSchema = z.object({ route: taxiRouteDtoSchema });
export type TaxiRouteResponse = z.infer<typeof taxiRouteResponseSchema>;
