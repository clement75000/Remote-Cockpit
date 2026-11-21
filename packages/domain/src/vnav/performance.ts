import {
  feet,
  feetPerMinute,
  nauticalMiles,
  type Feet,
  type FeetPerMinute,
  type NauticalMiles,
} from '../units';

/**
 * Aircraft parameters of the VNAV model (ADR-0013). The model is deliberately simple: still air,
 * standard speeds, and a ground distance per 1,000 ft for each altitude band. It is an
 * **advisory** cross-check of the FMS, not a performance computation.
 */
export interface GradientBand {
  /** The band applies below this altitude (the last band applies to everything above). */
  readonly belowFt: Feet;
  /** Ground distance flown per 1,000 ft climbed or descended in this band. */
  readonly nmPer1000Ft: NauticalMiles;
}

export interface VnavPerformance {
  readonly climb: readonly GradientBand[];
  /** Idle descent at the standard descent speeds (Mach / 300 kt / 250 kt below FL100). */
  readonly descent: readonly GradientBand[];
  /** Below it the speed is limited to 250 kt: the aircraft accelerates or slows down there. */
  readonly speedLimitAltitudeFt: Feet;
  /** Level-flight equivalent of the acceleration to climb speed at the speed limit altitude. */
  readonly climbAccelerationNm: NauticalMiles;
  /** Level-flight equivalent of the deceleration to 250 kt at the speed limit altitude. */
  readonly descentDecelerationNm: NauticalMiles;
  /** Intermediate approach flown level before the final approach (slowing to approach speed). */
  readonly approachLevelNm: NauticalMiles;
  /** Final approach path angle (degrees). */
  readonly finalApproachAngleDeg: number;
  /** Final approach starts this high above the runway when the plan has no approach fix. */
  readonly finalApproachHeightFt: Feet;
  readonly thresholdCrossingHeightFt: Feet;
  /** Steepest descent the advisor still calls flyable on idle with speedbrakes (negative). */
  readonly maxDescentRateFpm: FeetPerMinute;
}

/** Above any altitude the aircraft can reach: the last band. */
const TOP_FT = 99_999;

const band = (belowFt: number, nmPer1000Ft: number): GradientBand => ({
  belowFt: feet(belowFt),
  nmPer1000Ft: nauticalMiles(nmPer1000Ft),
});

/**
 * A320 family (FlyByWire A32NX), at typical weights:
 * - climb at 250 kt below FL100, then 300 kt / M.78, rate decreasing with altitude;
 * - idle descent at M.78 / 300 kt, 250 kt below FL100, about 3 NM per 1,000 ft;
 * - 3° final approach from the approach fix, 50 ft over the threshold.
 */
export const A320_VNAV_PERFORMANCE: VnavPerformance = {
  climb: [band(10_000, 1.8), band(20_000, 2.6), band(30_000, 3.8), band(TOP_FT, 5.5)],
  descent: [band(10_000, 2.8), band(25_000, 3.0), band(TOP_FT, 3.1)],
  speedLimitAltitudeFt: feet(10_000),
  climbAccelerationNm: nauticalMiles(4),
  descentDecelerationNm: nauticalMiles(6),
  approachLevelNm: nauticalMiles(4),
  finalApproachAngleDeg: 3,
  finalApproachHeightFt: feet(3_000),
  thresholdCrossingHeightFt: feet(50),
  maxDescentRateFpm: feetPerMinute(-3_500),
};

/** Feet gained (or lost) per NM in the band that contains `altitudeFt`. */
export function feetPerNm(bands: readonly GradientBand[], altitudeFt: number): number {
  const found = bands.find((b) => altitudeFt < b.belowFt) ?? bands.at(-1);
  return found ? 1_000 / found.nmPer1000Ft : 0;
}
