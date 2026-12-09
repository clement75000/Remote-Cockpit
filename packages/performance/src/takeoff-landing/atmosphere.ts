import { METERS_PER_SECOND_PER_KNOT, toRadians } from '@remote-cockpit/domain';
/**
 * International Standard Atmosphere (troposphere) and the conversions the takeoff and landing
 * model needs. Plain SI numbers inside the module; the public API takes and returns branded units.
 */

export const G = 9.80665;
export const SEA_LEVEL_DENSITY = 1.225;
const SEA_LEVEL_PRESSURE = 101_325;
const STANDARD_QNH_HPA = 1013.25;
const GAS_CONSTANT = 287.053;
const KELVIN = 273.15;
/** Near the ground one hectopascal is about 27 ft (ICAO rule used by pilots for QNH). */
const FEET_PER_HPA = 27;

export const MS_PER_KNOT = METERS_PER_SECOND_PER_KNOT;
export const NEWTONS_PER_POUND_FORCE = 4.4482216;
const SPEED_OF_SOUND_SEA_LEVEL = 340.294;

/** Pressure altitude (ft) of a field from its elevation and its QNH. */
export const pressureAltitude = (elevationFt: number, qnhHpa: number): number =>
  elevationFt + (STANDARD_QNH_HPA - qnhHpa) * FEET_PER_HPA;

/** ISA temperature (°C) at a pressure altitude (ft). */
export const isaTemperature = (pressureAltitudeFt: number): number =>
  15 - 1.98 * (pressureAltitudeFt / 1000);

/** Static pressure (Pa) at a pressure altitude (ft). */
export const pressureAt = (pressureAltitudeFt: number): number =>
  SEA_LEVEL_PRESSURE * Math.pow(1 - 6.8755856e-6 * pressureAltitudeFt, 5.2558797);

/** Air density (kg/m³) at a pressure altitude (ft) and an outside air temperature (°C). */
export const densityAt = (pressureAltitudeFt: number, temperatureC: number): number =>
  pressureAt(pressureAltitudeFt) / (GAS_CONSTANT * (temperatureC + KELVIN));

/** Speed of sound (m/s) at an outside air temperature (°C). */
export const speedOfSound = (temperatureC: number): number =>
  SPEED_OF_SOUND_SEA_LEVEL * Math.sqrt((temperatureC + KELVIN) / (15 + KELVIN));

/**
 * True airspeed (m/s) of a calibrated airspeed (m/s). Takeoff and landing speeds are low enough
 * (M < 0.3) to neglect compressibility: CAS ≈ EAS.
 */
export const trueFromCalibrated = (casMs: number, density: number): number =>
  casMs * Math.sqrt(SEA_LEVEL_DENSITY / density);

export interface WindComponents {
  /** Positive: headwind. Negative: tailwind. kt. */
  readonly headwind: number;
  /** Positive: from the right. kt. */
  readonly crosswind: number;
}

/** Head and cross components of a wind (from `directionDeg`) on a runway heading. */
export function windComponents(
  runwayHeadingDeg: number,
  windDirectionDeg: number,
  windSpeedKt: number,
): WindComponents {
  const angle = toRadians(windDirectionDeg - runwayHeadingDeg);
  return {
    headwind: windSpeedKt * Math.cos(angle),
    crosswind: windSpeedKt * Math.sin(angle),
  };
}

/**
 * The wind credited in the distances (CS-25.105(d)): not more than 50 % of the headwind, not less
 * than 150 % of the tailwind. kt, positive headwind.
 */
export const factoredHeadwind = (headwindKt: number): number =>
  headwindKt >= 0 ? 0.5 * headwindKt : 1.5 * headwindKt;
