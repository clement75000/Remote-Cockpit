import { z } from 'zod';
import { aircraftTypeIdSchema } from './aircraft';

/**
 * Takeoff and landing performance (Phase 11, ADR-0018): `POST /api/v1/performance/takeoff` and
 * `POST /api/v1/performance/landing`. Units are in the field names. Every result is advisory,
 * for simulation use only (FR-OPS-06), and echoes the inputs it was computed from.
 */

export const SIMULATION_ONLY_LABEL = 'SIMULATION USE ONLY - NOT FOR REAL-WORLD OPERATIONS';

/** ICAO runway condition code (RWYCC): 6 dry … 1 poor. */
export const runwayConditionSchema = z.union([
  z.literal(6),
  z.literal(5),
  z.literal(4),
  z.literal(3),
  z.literal(2),
  z.literal(1),
]);

export const performanceRunwaySchema = z.object({
  /** TORA (takeoff) or LDA (landing). */
  lengthM: z.number().min(300).max(7_000),
  headingTrue: z.number().min(0).max(360),
  elevationFt: z.number().min(-1_500).max(15_000),
  slopePercent: z.number().min(-3).max(3).default(0),
  /** ICAO runway condition code: 6 dry … 1 poor. */
  condition: runwayConditionSchema,
});
export type PerformanceRunway = z.infer<typeof performanceRunwaySchema>;

export const performanceWeatherSchema = z.object({
  windDirectionTrue: z.number().min(0).max(360),
  windSpeedKt: z.number().min(0).max(100),
  oatC: z.number().min(-60).max(60),
  qnhHpa: z.number().min(900).max(1_080),
});
export type PerformanceWeather = z.infer<typeof performanceWeatherSchema>;

const weightKg = z.number().min(30_000).max(120_000);

export const takeoffRequestSchema = z.object({
  /** Defaults to the detected aircraft. */
  aircraftType: aircraftTypeIdSchema.optional(),
  weightKg,
  conf: z.enum(['1+F', '2', '3']),
  runway: performanceRunwaySchema,
  weather: performanceWeatherSchema,
  antiIce: z.enum(['off', 'engine', 'engineAndWing']).default('off'),
  packs: z.boolean().default(true),
});
export type TakeoffRequest = z.infer<typeof takeoffRequestSchema>;

export const landingRequestSchema = z.object({
  aircraftType: aircraftTypeIdSchema.optional(),
  weightKg,
  conf: z.enum(['3', 'FULL']),
  braking: z.enum(['LO', 'MED', 'MAX']),
  reversers: z.boolean().default(true),
  runway: performanceRunwaySchema,
  weather: performanceWeatherSchema,
});
export type LandingRequest = z.infer<typeof landingRequestSchema>;

const warningSchema = z.object({ kind: z.string(), message: z.string() });

const conditionsSchema = {
  pressureAltitudeFt: z.number(),
  isaDeviationC: z.number(),
  /** Reported components: positive headwind, positive from the right. */
  headwindKt: z.number(),
  crosswindKt: z.number(),
};

export const takeoffResultDtoSchema = z.object({
  aircraftType: aircraftTypeIdSchema,
  label: z.literal(SIMULATION_ONLY_LABEL),
  inputs: takeoffRequestSchema.required({ aircraftType: true }),
  thrust: z.enum(['FLEX', 'TOGA']),
  /** `null` at TOGA. */
  flexC: z.number().int().nullable(),
  v1Kt: z.number().int(),
  vrKt: z.number().int(),
  v2Kt: z.number().int(),
  todrM: z.number(),
  asdrM: z.number(),
  marginM: z.number(),
  thrustReduction: z.number(),
  secondSegmentGradient: z.number(),
  limitWeightKg: z.number().nullable(),
  possible: z.boolean(),
  ...conditionsSchema,
  warnings: z.array(warningSchema),
});
export type TakeoffResultDto = z.infer<typeof takeoffResultDtoSchema>;

const landingDistanceSchema = z.object({
  conf: z.enum(['3', 'FULL']),
  braking: z.enum(['LO', 'MED', 'MAX']),
  vlsKt: z.number().int(),
  vappKt: z.number().int(),
  /** Actual, unfactored. */
  distanceM: z.number(),
  /** 115 % of the actual distance. */
  requiredM: z.number(),
  fits: z.boolean(),
  brakingLimited: z.boolean(),
});

export const landingResultDtoSchema = z.object({
  aircraftType: aircraftTypeIdSchema,
  label: z.literal(SIMULATION_ONLY_LABEL),
  inputs: landingRequestSchema.required({ aircraftType: true }),
  selected: landingDistanceSchema,
  table: z.array(landingDistanceSchema),
  marginM: z.number(),
  possible: z.boolean(),
  ...conditionsSchema,
  warnings: z.array(warningSchema),
});
export type LandingResultDto = z.infer<typeof landingResultDtoSchema>;
