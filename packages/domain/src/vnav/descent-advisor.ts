import {
  feet,
  feetPerMinute,
  nauticalMiles,
  type Feet,
  type FeetPerMinute,
  type Knots,
  type NauticalMiles,
} from '../units';
import { A320_VNAV_PERFORMANCE, type VnavPerformance } from './performance';
import {
  altitudeOnProfile,
  upperLimitFt,
  type AltitudeConstraint,
  type VerticalProfile,
} from './vertical-profile';

/**
 * Vertical deviation and descent advisor (FR-NAV-11, FR-NAV-12, ADR-0013). Pure: a function of
 * the computed profile and one aircraft sample. Advisory only.
 */
export interface VnavSample {
  readonly altitudeFt: Feet;
  readonly verticalSpeedFpm: FeetPerMinute;
  readonly groundSpeedKt: Knots;
  readonly onGround: boolean;
  /** From the flight plan sequencing, along the route. */
  readonly distanceToDestinationNm: NauticalMiles;
}

export type VnavPhase = 'preflight' | 'climb' | 'cruise' | 'descent' | 'approach' | 'landed';

/**
 * - `climb` / `cruise`: nothing to do yet;
 * - `descendNow`: at (or past) the TOD and still level: start the descent;
 * - `onPath`: within the path tolerance;
 * - `high`: above the path: increase the descent rate;
 * - `expedite`: well above the path, or the next constraint needs more than an idle descent
 *   gives: speedbrakes / expedite;
 * - `low`: below the path: reduce the descent rate or level off;
 * - `none`: on the ground, or on the final approach (the approach guidance has the say).
 */
export type DescentAdvice =
  'none' | 'climb' | 'cruise' | 'descendNow' | 'onPath' | 'high' | 'expedite' | 'low';

export interface NextDescentConstraint {
  readonly legIndex: number;
  readonly ident: string;
  readonly constraint: AltitudeConstraint;
  readonly distanceNm: NauticalMiles;
  /** Altitude to be at, at the waypoint (the upper limit of the constraint). */
  readonly targetAltitudeFt: Feet;
  /** V/S that reaches the target at the waypoint from here, at the current ground speed. */
  readonly requiredVerticalSpeedFpm: FeetPerMinute | null;
  /** Flight path angle that reaches it (degrees, negative down). */
  readonly requiredFlightPathAngleDeg: number;
}

export interface VnavStatus {
  readonly planId: string;
  readonly phase: VnavPhase;
  readonly distanceFromOriginNm: NauticalMiles;
  readonly profileAltitudeFt: Feet;
  /** Aircraft minus profile altitude: positive when high. */
  readonly verticalDeviationFt: Feet;
  /** Negative once passed. */
  readonly distanceToTocNm: NauticalMiles;
  readonly distanceToTodNm: NauticalMiles;
  readonly distanceToBodNm: NauticalMiles;
  /** V/S that follows the profile here at the current ground speed. */
  readonly pathVerticalSpeedFpm: FeetPerMinute | null;
  readonly currentVerticalSpeedFpm: FeetPerMinute;
  readonly nextConstraint: NextDescentConstraint | null;
  readonly advice: DescentAdvice;
}

/** Deviation thresholds of the advisor (ft). */
export const ON_PATH_FT = 300;
export const EXPEDITE_FT = 1_000;
export const LOW_FT = -500;
/** Within this distance before the TOD the advisor says "descend now". */
const DESCEND_NOW_NM = 1;
/** Still level: a V/S above this is not a descent. */
const LEVEL_VS_FPM = -300;
const MIN_GROUND_SPEED_KT = 30;
const FEET_PER_NM = 6_076.12;

const round = (value: number, step: number): number =>
  step < 1 ? Math.round(value / step) / Math.round(1 / step) : Math.round(value / step) * step;

function phaseOf(profile: VerticalProfile, sample: VnavSample, alongNm: number): VnavPhase {
  if (sample.onGround) return alongNm > profile.totalDistanceNm / 2 ? 'landed' : 'preflight';
  if (alongNm >= profile.bod.distanceFromOriginNm) return 'approach';
  if (alongNm >= profile.tod.distanceFromOriginNm) return 'descent';
  if (alongNm >= profile.toc.distanceFromOriginNm && profile.cruiseReached) return 'cruise';
  return 'climb';
}

function nextConstraint(
  profile: VerticalProfile,
  sample: VnavSample,
  alongNm: number,
): NextDescentConstraint | null {
  for (const c of profile.constraints) {
    const target = upperLimitFt(c.constraint);
    const distance = c.distanceFromOriginNm - alongNm;
    if (c.phase !== 'descent' || target === null || distance <= 0) continue;
    const toLose = sample.altitudeFt - target;
    const minutes =
      sample.groundSpeedKt >= MIN_GROUND_SPEED_KT ? (distance / sample.groundSpeedKt) * 60 : null;
    return {
      legIndex: c.legIndex,
      ident: c.ident,
      constraint: c.constraint,
      distanceNm: nauticalMiles(round(distance, 0.1)),
      targetAltitudeFt: feet(target),
      requiredVerticalSpeedFpm:
        minutes === null || toLose <= 0 ? null : feetPerMinute(round(-toLose / minutes, 10)),
      requiredFlightPathAngleDeg: round(
        (Math.atan2(target - sample.altitudeFt, distance * FEET_PER_NM) * 180) / Math.PI,
        0.1,
      ),
    };
  }
  return null;
}

function adviceOf(
  phase: VnavPhase,
  deviationFt: number,
  sample: VnavSample,
  distanceToTodNm: number,
  next: NextDescentConstraint | null,
  perf: VnavPerformance,
): DescentAdvice {
  switch (phase) {
    case 'preflight':
    case 'landed':
    case 'approach':
      return 'none';
    case 'climb':
      return 'climb';
    case 'cruise':
      return distanceToTodNm <= DESCEND_NOW_NM ? 'descendNow' : 'cruise';
    case 'descent': {
      const descending = sample.verticalSpeedFpm < LEVEL_VS_FPM;
      const required = next?.requiredVerticalSpeedFpm ?? 0;
      if (deviationFt > EXPEDITE_FT || required < perf.maxDescentRateFpm) return 'expedite';
      if (deviationFt > ON_PATH_FT) return descending ? 'high' : 'descendNow';
      if (deviationFt < LOW_FT) return 'low';
      return 'onPath';
    }
  }
}

export function vnavStatus(
  profile: VerticalProfile,
  sample: VnavSample,
  perf: VnavPerformance = A320_VNAV_PERFORMANCE,
): VnavStatus {
  const alongNm = Math.max(
    0,
    Math.min(profile.totalDistanceNm, profile.totalDistanceNm - sample.distanceToDestinationNm),
  );
  const phase = phaseOf(profile, sample, alongNm);
  const profileAltitude = altitudeOnProfile(profile, alongNm);
  const deviation = sample.altitudeFt - profileAltitude;
  // Profile gradient here (ft per NM), from a short look-ahead.
  const gradient = altitudeOnProfile(profile, alongNm + 0.5) - profileAltitude;
  const pathVs =
    sample.groundSpeedKt >= MIN_GROUND_SPEED_KT
      ? (gradient / 0.5) * (sample.groundSpeedKt / 60)
      : null;
  const toTod = profile.tod.distanceFromOriginNm - alongNm;
  const next = nextConstraint(profile, sample, alongNm);
  return {
    planId: profile.planId,
    phase,
    distanceFromOriginNm: nauticalMiles(round(alongNm, 0.1)),
    profileAltitudeFt: feet(Math.round(profileAltitude)),
    verticalDeviationFt: feet(round(deviation, 10)),
    distanceToTocNm: nauticalMiles(round(profile.toc.distanceFromOriginNm - alongNm, 0.1)),
    distanceToTodNm: nauticalMiles(round(toTod, 0.1)),
    distanceToBodNm: nauticalMiles(round(profile.bod.distanceFromOriginNm - alongNm, 0.1)),
    pathVerticalSpeedFpm: pathVs === null ? null : feetPerMinute(round(pathVs, 10)),
    currentVerticalSpeedFpm: sample.verticalSpeedFpm,
    nextConstraint: next,
    advice: adviceOf(phase, deviation, sample, toTod, next, perf),
  };
}
