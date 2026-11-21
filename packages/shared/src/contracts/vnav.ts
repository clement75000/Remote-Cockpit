import { z } from 'zod';

/**
 * VNAV contract (Phase 6, ADR-0013): `GET /api/v1/flight-plan/vertical-profile` and the WS
 * channels `vnav` (the profile, on change) and `vnav.status` (deviation and advice, 1 Hz).
 * Mirrors `VerticalProfile` / `VnavStatus` of `@remote-cockpit/domain`; the application tests
 * assert that computed values parse with these schemas. Everything here is **advisory**.
 */
const point = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });

const altitudeConstraintSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('altAt'), altitudeFt: z.number() }),
  z.object({ kind: z.literal('altAtOrAbove'), altitudeFt: z.number() }),
  z.object({ kind: z.literal('altAtOrBelow'), altitudeFt: z.number() }),
  z.object({ kind: z.literal('altWindow'), lowerFt: z.number(), upperFt: z.number() }),
]);

const markerSchema = z.object({
  kind: z.enum(['toc', 'tod', 'bod']),
  distanceFromOriginNm: z.number().nonnegative(),
  altitudeFt: z.number(),
  position: point,
});

export const verticalProfileDtoSchema = z.object({
  planId: z.string(),
  source: z.literal('computed'),
  cruiseAltitudeFt: z.number(),
  cruiseReached: z.boolean(),
  totalDistanceNm: z.number().nonnegative(),
  points: z.array(
    z.object({ distanceFromOriginNm: z.number().nonnegative(), altitudeFt: z.number() }),
  ),
  toc: markerSchema,
  tod: markerSchema,
  bod: markerSchema,
  constraints: z.array(
    z.object({
      legIndex: z.number().int().nonnegative(),
      ident: z.string(),
      phase: z.enum(['climb', 'descent']),
      constraint: altitudeConstraintSchema,
      distanceFromOriginNm: z.number().nonnegative(),
      predictedAltitudeFt: z.number(),
      met: z.boolean(),
    }),
  ),
  /** The T/C and T/D the plan source computed (FMS, SimBrief), compared with the profile. */
  reference: z
    .object({
      source: z.enum(['simbrief', 'planFile', 'fms']),
      tocDistanceFromOriginNm: z.number().nullable(),
      todDistanceFromOriginNm: z.number().nullable(),
      todDeltaNm: z.number().nullable(),
      todWithinTolerance: z.boolean().nullable(),
    })
    .nullable(),
});
export type VerticalProfileDto = z.infer<typeof verticalProfileDtoSchema>;

/** Why there is no profile: no plan, or a plan without a route or cruise altitude. */
export const verticalProfileUnavailableSchema = z.enum(['noPlan', 'noRoute', 'noCruiseAltitude']);
export type VerticalProfileUnavailable = z.infer<typeof verticalProfileUnavailableSchema>;

/** `GET /api/v1/flight-plan/vertical-profile`. */
export const verticalProfileResponseSchema = z.object({
  profile: verticalProfileDtoSchema.nullable(),
  unavailable: verticalProfileUnavailableSchema.nullable(),
});
export type VerticalProfileResponse = z.infer<typeof verticalProfileResponseSchema>;

/** `vnav.status` channel; `null` = no profile or no aircraft. */
export const vnavStatusDtoSchema = z
  .object({
    planId: z.string(),
    phase: z.enum(['preflight', 'climb', 'cruise', 'descent', 'approach', 'landed']),
    distanceFromOriginNm: z.number().nonnegative(),
    profileAltitudeFt: z.number(),
    verticalDeviationFt: z.number(),
    distanceToTocNm: z.number(),
    distanceToTodNm: z.number(),
    distanceToBodNm: z.number(),
    pathVerticalSpeedFpm: z.number().nullable(),
    currentVerticalSpeedFpm: z.number(),
    nextConstraint: z
      .object({
        legIndex: z.number().int().nonnegative(),
        ident: z.string(),
        constraint: altitudeConstraintSchema,
        distanceNm: z.number().nonnegative(),
        targetAltitudeFt: z.number(),
        requiredVerticalSpeedFpm: z.number().nullable(),
        requiredFlightPathAngleDeg: z.number(),
      })
      .nullable(),
    advice: z.enum(['none', 'climb', 'cruise', 'descendNow', 'onPath', 'high', 'expedite', 'low']),
  })
  .nullable();
export type VnavStatusDto = z.infer<typeof vnavStatusDtoSchema>;
