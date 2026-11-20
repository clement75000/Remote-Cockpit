import { z } from 'zod';

/**
 * Flight plan contract (`/api/v1/flight-plan`, WS channels `flightPlan` and
 * `flightPlan.progress`). Mirrors `FlightPlan` / `FlightPlanProgress` of `@remote-cockpit/domain`;
 * contract tests assert that built plans parse with these schemas.
 */
const point = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });

const constraintSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('altAt'), altitudeFt: z.number() }),
  z.object({ kind: z.literal('altAtOrAbove'), altitudeFt: z.number() }),
  z.object({ kind: z.literal('altAtOrBelow'), altitudeFt: z.number() }),
  z.object({ kind: z.literal('altWindow'), lowerFt: z.number(), upperFt: z.number() }),
  z.object({ kind: z.literal('speedAtOrBelow'), speedKt: z.number() }),
]);

const airportSchema = z.object({
  icao: z.string(),
  name: z.string().nullable(),
  position: point,
  runway: z.string().nullable(),
  elevationFt: z.number().nullable(),
});

export const flightPlanDtoSchema = z.object({
  id: z.string(),
  source: z.enum(['simbrief', 'planFile']),
  importedAt: z.number(),
  callsign: z.string().nullable(),
  origin: airportSchema,
  destination: airportSchema,
  alternate: airportSchema.nullable(),
  cruiseAltitudeFt: z.number().nullable(),
  route: z.string(),
  sid: z.string().nullable(),
  star: z.string().nullable(),
  approach: z.string().nullable(),
  legs: z.array(
    z.object({
      to: z.object({
        ident: z.string(),
        name: z.string().nullable(),
        kind: z.enum(['airport', 'fix', 'navaid', 'latLon']),
        position: point,
      }),
      via: z.string().nullable(),
      segment: z.enum(['sid', 'enroute', 'star', 'approach', 'destination']),
      courseTrue: z.number(),
      distanceNm: z.number().nonnegative(),
      plannedAltitudeFt: z.number().nullable(),
      constraints: z.array(constraintSchema),
    }),
  ),
  totalDistanceNm: z.number().nonnegative(),
  markers: z.array(
    z.object({
      kind: z.enum(['toc', 'tod']),
      position: point,
      distanceFromOriginNm: z.number().nonnegative(),
    }),
  ),
});
export type FlightPlanDto = z.infer<typeof flightPlanDtoSchema>;

/** `GET /api/v1/flight-plan` and the imports. `plan: null` = no active plan. */
export const flightPlanResponseSchema = z.object({ plan: flightPlanDtoSchema.nullable() });
export type FlightPlanResponse = z.infer<typeof flightPlanResponseSchema>;

/** `flightPlan.progress` channel. `null` = no plan or no aircraft position. */
export const flightPlanProgressDtoSchema = z
  .object({
    planId: z.string(),
    activeLegIndex: z.number().int().nonnegative(),
    distanceToNextNm: z.number().nonnegative(),
    crossTrackNm: z.number(),
    timeToNextS: z.number().nonnegative().nullable(),
    distanceToDestinationNm: z.number().nonnegative(),
    complete: z.boolean(),
  })
  .nullable();
export type FlightPlanProgressDto = z.infer<typeof flightPlanProgressDtoSchema>;

/** `POST /api/v1/flight-plan/simbrief`: the pilot's SimBrief username or numeric pilot ID. */
export const simBriefImportRequestSchema = z.union([
  z.object({
    username: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_.-]{1,64}$/),
  }),
  z.object({
    userId: z
      .string()
      .trim()
      .regex(/^\d{1,12}$/),
  }),
]);
export type SimBriefImportRequest = z.infer<typeof simBriefImportRequestSchema>;

/** `POST /api/v1/flight-plan/plan-file`: the text of an MSFS `.pln` file. */
export const planFileImportRequestSchema = z.object({
  fileName: z.string().max(255).optional(),
  content: z.string().min(1).max(1_000_000),
});
export type PlanFileImportRequest = z.infer<typeof planFileImportRequestSchema>;
