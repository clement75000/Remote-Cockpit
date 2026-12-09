import type { Brand } from '@remote-cockpit/shared';

/**
 * Physical quantities are branded so that, e.g., feet and metres can never be mixed silently.
 * Construct them with the factory functions below, which reject non-finite input.
 */
export type Feet = Brand<number, 'Feet'>;
export type Meters = Brand<number, 'Meters'>;
export type NauticalMiles = Brand<number, 'NauticalMiles'>;
export type Knots = Brand<number, 'Knots'>;
export type FeetPerMinute = Brand<number, 'FeetPerMinute'>;
export type Kilograms = Brand<number, 'Kilograms'>;
export type DegreesTrue = Brand<number, 'DegreesTrue'>;
export type DegreesMagnetic = Brand<number, 'DegreesMagnetic'>;
export type Hectopascals = Brand<number, 'Hectopascals'>;
export type Celsius = Brand<number, 'Celsius'>;
export type Volts = Brand<number, 'Volts'>;
/** Milliseconds since the Unix epoch. */
export type Timestamp = Brand<number, 'Timestamp'>;
/**
 * A centre of gravity position in percent of the mean aerodynamic chord: 0 % at the leading
 * edge of the MAC, 100 % at its trailing edge.
 */
export type PercentMac = Brand<number, 'PercentMac'>;

export const METERS_PER_FOOT = 0.3048;
export const METERS_PER_NAUTICAL_MILE = 1852;
/** One knot in metres per second. */
export const METERS_PER_SECOND_PER_KNOT = METERS_PER_NAUTICAL_MILE / 3600;

function finite(value: number, unit: string): number {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${unit} must be a finite number, got ${String(value)}`);
  }
  return value;
}

export const feet = (value: number): Feet => finite(value, 'Feet') as Feet;
export const meters = (value: number): Meters => finite(value, 'Meters') as Meters;
export const nauticalMiles = (value: number): NauticalMiles =>
  finite(value, 'NauticalMiles') as NauticalMiles;
export const knots = (value: number): Knots => finite(value, 'Knots') as Knots;
export const feetPerMinute = (value: number): FeetPerMinute =>
  finite(value, 'FeetPerMinute') as FeetPerMinute;
export const kilograms = (value: number): Kilograms => finite(value, 'Kilograms') as Kilograms;
export const hectopascals = (value: number): Hectopascals =>
  finite(value, 'Hectopascals') as Hectopascals;
export const volts = (value: number): Volts => finite(value, 'Volts') as Volts;
export const celsius = (value: number): Celsius => finite(value, 'Celsius') as Celsius;
export const timestamp = (value: number): Timestamp => finite(value, 'Timestamp') as Timestamp;
export const percentMac = (value: number): PercentMac => finite(value, 'PercentMac') as PercentMac;

/** Normalises any angle into [0, 360). */
function normalizeDegrees(value: number): number {
  const normalized = finite(value, 'Degrees') % 360;
  if (normalized < 0) return normalized + 360;
  // `-360 % 360` yields -0; collapse it to +0 so equality checks behave.
  return normalized === 0 ? 0 : normalized;
}

export const degreesTrue = (value: number): DegreesTrue => normalizeDegrees(value) as DegreesTrue;
export const degreesMagnetic = (value: number): DegreesMagnetic =>
  normalizeDegrees(value) as DegreesMagnetic;

export const feetToMeters = (value: Feet): Meters => meters(value * METERS_PER_FOOT);
export const metersToFeet = (value: Meters): Feet => feet(value / METERS_PER_FOOT);
export const nauticalMilesToMeters = (value: NauticalMiles): Meters =>
  meters(value * METERS_PER_NAUTICAL_MILE);
export const metersToNauticalMiles = (value: Meters): NauticalMiles =>
  nauticalMiles(value / METERS_PER_NAUTICAL_MILE);

/** Converts a true heading to magnetic using the local variation (east positive). */
export const trueToMagnetic = (heading: DegreesTrue, variationEast: number): DegreesMagnetic =>
  degreesMagnetic(heading - variationEast);
