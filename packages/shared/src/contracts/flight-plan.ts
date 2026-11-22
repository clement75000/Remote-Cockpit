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
  z.object({ kind: z.literal('speedAt'), speedKt: z.number() }),
  z.object({ kind: z.literal('speedAtOrAbove'), speedKt: z.number() }),
]);

const airportSchema = z.object({
  icao: z.string(),
  name: z.string().nullable(),
  position: point,
  runway: z.string().nullable(),
  runwayThreshold: point.nullable().default(null),
  elevationFt: z.number().nullable(),
});

const kg = z.number().nullable();
const transitionSchema = z.object({
  altitudeFt: z.number().nullable(),
  levelFt: z.number().nullable(),
});
const weatherTextSchema = z.object({ metar: z.string().nullable(), taf: z.string().nullable() });

/** OFP figures (Phase 12): masses in kg, times in ms since epoch; `null` when the OFP omits one. */
export const ofpDtoSchema = z.object({
  aircraftIcao: z.string().nullable(),
  registration: z.string().nullable(),
  costIndex: z.number().nullable(),
  avgWindComponentKt: z.number().nullable(),
  airDistanceNm: z.number().nullable(),
  enrouteTimeMin: z.number().nullable(),
  scheduledOut: z.number().nullable(),
  scheduledIn: z.number().nullable(),
  fuel: z.object({
    blockKg: kg,
    taxiKg: kg,
    tripKg: kg,
    contingencyKg: kg,
    alternateKg: kg,
    finalReserveKg: kg,
    extraKg: kg,
    minTakeoffKg: kg,
    takeoffKg: kg,
    landingKg: kg,
  }),
  weights: z.object({
    zeroFuelKg: kg,
    maxZeroFuelKg: kg,
    takeoffKg: kg,
    maxTakeoffKg: kg,
    landingKg: kg,
    maxLandingKg: kg,
  }),
  originTransition: transitionSchema,
  destinationTransition: transitionSchema,
  originWeather: weatherTextSchema,
  destinationWeather: weatherTextSchema,
  alternateWeather: weatherTextSchema,
});
export type OfpDto = z.infer<typeof ofpDtoSchema>;

export const flightPlanDtoSchema = z.object({
  id: z.string(),
  source: z.enum(['simbrief', 'planFile', 'fms']),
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
      segment: z.enum(['sid', 'enroute', 'star', 'approach', 'destination', 'missedApproach']),
      courseTrue: z.number(),
      distanceNm: z.number().nonnegative(),
      plannedAltitudeFt: z.number().nullable(),
      constraints: z.array(constraintSchema),
      legType: z.string().nullable(),
      discontinuityAfter: z.boolean(),
      pilotEntered: z.boolean(),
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
  pendingRevision: z.boolean(),
  /** Load figures of the OFP, kg (Phase 10); absent in plans saved before it. */
  plannedLoad: z
    .object({
      passengers: z.number().int().nonnegative(),
      passengerMassKg: z.number().nonnegative(),
      baggageMassKg: z.number().nonnegative(),
      freightKg: z.number().nonnegative(),
      blockFuelKg: z.number().nonnegative(),
      taxiFuelKg: z.number().nonnegative(),
      tripFuelKg: z.number().nonnegative(),
    })
    .nullable()
    .default(null),
  /** OFP figures (Phase 12, SimBrief only); absent in plans saved before it. */
  ofp: ofpDtoSchema.nullable().default(null),
});
export type FlightPlanDto = z.infer<typeof flightPlanDtoSchema>;

/** State of the live link to the aircraft's FMS (ADR-0012). */
export const fmsLinkDtoSchema = z.object({
  status: z.enum(['disabled', 'unreachable', 'noAircraft', 'empty', 'connected']),
  /** What is missing, in words the pilot can act on; empty when connected. */
  detail: z.string(),
});
export type FmsLinkDto = z.infer<typeof fmsLinkDtoSchema>;

/**
 * `GET /api/v1/flight-plan` and the imports. `plan: null` = no active plan. `fms` (GET only)
 * reports the live FMS link.
 */
export const flightPlanResponseSchema = z.object({
  plan: flightPlanDtoSchema.nullable(),
  fms: fmsLinkDtoSchema.optional(),
});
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
