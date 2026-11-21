import {
  G,
  MS_PER_KNOT,
  SEA_LEVEL_DENSITY,
  densityAt,
  isaTemperature,
  pressureAt,
  speedOfSound,
  trueFromCalibrated,
} from './atmosphere';
import type { AntiIce, FlapConf, PerformanceDefinition } from './definition';

/** The air and the runway a run takes place in: plain SI numbers. */
export interface RunEnvironment {
  readonly pressureAltitudeFt: number;
  readonly oatC: number;
  readonly density: number;
  /** Pressure ratio δ = p / p0. */
  readonly delta: number;
  /** Factored headwind (CS-25.105(d)), m/s; negative: tailwind. */
  readonly headwind: number;
  /** Uphill positive, as a fraction (1 % = 0.01). */
  readonly slope: number;
}

export function runEnvironment(
  pressureAltitudeFt: number,
  oatC: number,
  factoredHeadwindKt: number,
  slopePercent: number,
): RunEnvironment {
  return {
    pressureAltitudeFt,
    oatC,
    density: densityAt(pressureAltitudeFt, oatC),
    delta: pressureAt(pressureAltitudeFt) / pressureAt(0),
    headwind: factoredHeadwindKt * MS_PER_KNOT,
    slope: slopePercent / 100,
  };
}

/** 1-g stall speed (CAS, m/s) of a configuration at a mass. */
export function stallSpeed(
  definition: PerformanceDefinition,
  conf: FlapConf,
  mass: number,
): number {
  const { clMax } = definition.confs[conf];
  return Math.sqrt((2 * mass * G) / (SEA_LEVEL_DENSITY * definition.wingArea * clMax));
}

export interface ThrustSetting {
  /** The temperature the engines are rated at: the OAT (TOGA) or the FLEX temperature, °C. */
  readonly ratingTemperatureC: number;
  readonly antiIce: AntiIce;
  readonly packs: boolean;
}

/** Fraction of the flat-rated thrust delivered at a rating temperature (static, before bleeds). */
export function temperatureRatio(
  definition: PerformanceDefinition,
  pressureAltitudeFt: number,
  ratingTemperatureC: number,
): number {
  const flatRated = isaTemperature(pressureAltitudeFt) + definition.thrust.flatRatedIsaDeviation;
  const above = Math.max(0, ratingTemperatureC - flatRated);
  return Math.max(0.3, 1 - definition.thrust.lapsePerDegree * above);
}

/** Takeoff thrust at the field's altitude as a fraction of the sea-level thrust. */
export const altitudeRatio = (
  definition: PerformanceDefinition,
  environment: RunEnvironment,
): number => Math.pow(environment.delta, definition.thrust.altitudeExponent);

/** Thrust of one engine (N) at a true airspeed (m/s). */
export function engineThrust(
  definition: PerformanceDefinition,
  environment: RunEnvironment,
  setting: ThrustSetting,
  trueAirspeed: number,
): number {
  const { thrust } = definition;
  const mach = Math.max(0, trueAirspeed) / speedOfSound(environment.oatC);
  const machRatio = 1 + thrust.mach1 * mach + thrust.mach2 * mach * mach;
  const bleeds = 1 - thrust.antiIceLoss[setting.antiIce] - (setting.packs ? thrust.packsLoss : 0);
  return (
    thrust.staticPerEngine *
    altitudeRatio(definition, environment) *
    temperatureRatio(definition, environment.pressureAltitudeFt, setting.ratingTemperatureC) *
    machRatio *
    bleeds
  );
}

/** Dynamic pressure times wing area (N per unit of coefficient) at a true airspeed (m/s). */
export const qS = (
  definition: PerformanceDefinition,
  density: number,
  trueAirspeed: number,
): number => 0.5 * density * trueAirspeed * Math.abs(trueAirspeed) * definition.wingArea;

/** Induced drag coefficient of a lift coefficient. */
export const inducedDrag = (definition: PerformanceDefinition, lift: number): number =>
  (lift * lift) / (Math.PI * definition.aspectRatio * definition.oswaldEfficiency);

/** True airspeed (m/s) of a calibrated airspeed (kt) in a run's air. */
export const trueAirspeedOf = (environment: RunEnvironment, casKt: number): number =>
  trueFromCalibrated(casKt * MS_PER_KNOT, environment.density);

/** Ground speed (m/s) of a calibrated airspeed (kt) in a run's air and wind. */
export const groundSpeedOf = (environment: RunEnvironment, casKt: number): number =>
  trueAirspeedOf(environment, casKt) - environment.headwind;

const STEP_S = 0.1;
const MAX_TIME_S = 240;
/** A run that never reaches its speed (the aircraft cannot accelerate) is infinitely long. */
export const UNREACHABLE = Number.POSITIVE_INFINITY;

export interface RunSegment {
  readonly distance: number;
  /** Ground speed at the end, m/s. */
  readonly groundSpeed: number;
}

/**
 * Integrates a ground run from a ground speed until the true airspeed reaches `untilTrue`
 * (accelerating, `untilTrue` above) or the aircraft stops (decelerating, `untilTrue` null).
 * `acceleration` is given the true airspeed (m/s) and returns m/s². Second-order (midpoint)
 * steps of 100 ms: the distances are exact to about a metre.
 */
export function integrateRun(
  environment: RunEnvironment,
  startGroundSpeed: number,
  untilTrue: number | null,
  acceleration: (trueAirspeed: number) => number,
): RunSegment {
  let groundSpeed = startGroundSpeed;
  let distance = 0;
  const done = (gs: number): boolean =>
    untilTrue === null ? gs <= 0 : gs + environment.headwind >= untilTrue;
  if (done(groundSpeed)) return { distance: 0, groundSpeed };
  for (let time = 0; time < MAX_TIME_S; time += STEP_S) {
    const a1 = acceleration(groundSpeed + environment.headwind);
    const mid = groundSpeed + (a1 * STEP_S) / 2;
    const a2 = acceleration(mid + environment.headwind);
    const next = groundSpeed + a2 * STEP_S;
    if (untilTrue === null ? a2 >= 0 : a2 <= 0) return { distance: UNREACHABLE, groundSpeed };
    if (done(next)) {
      // Interpolate the last step to land exactly on the target speed.
      const target = untilTrue === null ? 0 : untilTrue - environment.headwind;
      const fraction = (target - groundSpeed) / (next - groundSpeed);
      distance += ((groundSpeed + target) / 2) * STEP_S * fraction;
      return { distance, groundSpeed: target };
    }
    distance += ((groundSpeed + next) / 2) * STEP_S;
    groundSpeed = next;
  }
  return { distance: UNREACHABLE, groundSpeed };
}
