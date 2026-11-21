import {
  feet,
  knots,
  type Celsius,
  type DegreesTrue,
  type Feet,
  type Hectopascals,
  type Kilograms,
  type Knots,
  type Meters,
} from '@remote-cockpit/domain';
import { isaTemperature, pressureAltitude, windComponents } from './atmosphere';
import type {
  LandingBraking,
  LandingConf,
  PerformanceDefinition,
  RunwayConditionCode,
} from './definition';

/** The runway as the pilot enters it (or as the airport data and plan prefill it). */
export interface RunwayEntry {
  /** Takeoff: TORA, taken as TODA and ASDA too (no clearway or stopway credited). Landing: LDA. */
  readonly length: Meters;
  /** Same reference as the wind: true when the wind comes from a METAR. */
  readonly headingTrue: DegreesTrue;
  readonly elevation: Feet;
  /** Uphill positive, percent. */
  readonly slopePercent: number;
  readonly condition: RunwayConditionCode;
}

export interface SurfaceWeather {
  /** Direction the wind blows from, true. */
  readonly windDirectionTrue: DegreesTrue;
  readonly windSpeed: Knots;
  readonly oat: Celsius;
  readonly qnh: Hectopascals;
}

/** What the model computed the conditions to be, shown with every result (FR-OPS-06). */
export interface Conditions {
  readonly pressureAltitude: Feet;
  readonly isaDeviation: number;
  /** Reported components, not factored; positive headwind, positive from the right. */
  readonly headwind: Knots;
  readonly crosswind: Knots;
}

export type PerformanceWarning =
  | { readonly kind: 'overweight'; readonly weight: Kilograms; readonly limit: Kilograms }
  | {
      readonly kind: 'runwayTooShort';
      readonly required: Meters;
      readonly available: Meters;
      /** Heaviest takeoff the runway and the climb allow, TOGA. */
      readonly limitWeight: Kilograms;
    }
  | { readonly kind: 'climbLimited'; readonly gradient: number; readonly required: number }
  | { readonly kind: 'tailwind'; readonly tailwind: Knots; readonly limit: Knots }
  | { readonly kind: 'crosswind'; readonly crosswind: Knots; readonly limit: Knots }
  | { readonly kind: 'flexNotAllowed'; readonly condition: RunwayConditionCode }
  | { readonly kind: 'outsideEnvelope'; readonly reason: 'pressureAltitude' | 'temperature' }
  | {
      readonly kind: 'landingDistance';
      readonly required: Meters;
      readonly available: Meters;
      /** The lightest change that fits the runway, if any. */
      readonly alternative: { readonly conf: LandingConf; readonly braking: LandingBraking } | null;
    }
  | { readonly kind: 'autobrakeLimited'; readonly braking: LandingBraking };

export function conditionsOf(runway: RunwayEntry, weather: SurfaceWeather): Conditions {
  const altitude = pressureAltitude(runway.elevation, weather.qnh);
  const wind = windComponents(runway.headingTrue, weather.windDirectionTrue, weather.windSpeed);
  return {
    pressureAltitude: feet(altitude),
    isaDeviation: weather.oat - isaTemperature(altitude),
    headwind: knots(wind.headwind),
    crosswind: knots(wind.crosswind),
  };
}

/** Warnings common to takeoff and landing: wind limits and the operating envelope. */
export function environmentWarnings(
  definition: PerformanceDefinition,
  runway: RunwayEntry,
  weather: SurfaceWeather,
  conditions: Conditions,
  maxTailwind: Knots,
): PerformanceWarning[] {
  const warnings: PerformanceWarning[] = [];
  const { limits } = definition;
  if (conditions.pressureAltitude > limits.maxPressureAltitude)
    warnings.push({ kind: 'outsideEnvelope', reason: 'pressureAltitude' });
  if (weather.oat > limits.maxTemperature)
    warnings.push({ kind: 'outsideEnvelope', reason: 'temperature' });
  const headwind: number = conditions.headwind;
  const tailwind = -headwind;
  if (tailwind > maxTailwind + 0.5)
    warnings.push({ kind: 'tailwind', tailwind: knots(tailwind), limit: maxTailwind });
  const crosswind = Math.abs(conditions.crosswind);
  const crosswindLimit = definition.runwayConditions[runway.condition].maxCrosswind;
  if (crosswind > crosswindLimit + 0.5)
    warnings.push({ kind: 'crosswind', crosswind: knots(crosswind), limit: crosswindLimit });
  return warnings;
}

const round = (value: number): string => String(Math.round(value));
const tonnes = (value: number): string => (value / 1000).toFixed(1);
const percent = (value: number): string => (value * 100).toFixed(1);

const BRAKING_NAMES: Readonly<Record<LandingBraking, string>> = {
  LO: 'autobrake LO',
  MED: 'autobrake MED',
  MAX: 'maximum manual braking',
};

/** The sentence the pilot reads for a warning. */
export function describeWarning(warning: PerformanceWarning): string {
  switch (warning.kind) {
    case 'overweight':
      return `Weight ${tonnes(warning.weight)} t is above the limit of ${tonnes(warning.limit)} t.`;
    case 'runwayTooShort':
      return `Runway too short: ${round(warning.required)} m needed, ${round(warning.available)} m available. Heaviest takeoff weight at TOGA: ${tonnes(warning.limitWeight)} t.`;
    case 'climbLimited':
      return `One-engine climb gradient ${percent(warning.gradient)} % is below the required ${percent(warning.required)} %.`;
    case 'tailwind':
      return `Tailwind ${round(warning.tailwind)} kt is above the limit of ${round(warning.limit)} kt.`;
    case 'crosswind':
      return `Crosswind ${round(warning.crosswind)} kt is above the limit of ${round(warning.limit)} kt for this runway condition.`;
    case 'flexNotAllowed':
      return `FLEX is not allowed on a contaminated runway (RWYCC ${String(warning.condition)}): TOGA.`;
    case 'outsideEnvelope':
      return warning.reason === 'pressureAltitude'
        ? 'The field is above the takeoff and landing altitude limit.'
        : 'The temperature is above the takeoff and landing limit.';
    case 'landingDistance':
      return `Landing distance ${round(warning.required)} m exceeds the ${round(warning.available)} m available.${
        warning.alternative
          ? ` CONF ${warning.alternative.conf} with ${BRAKING_NAMES[warning.alternative.braking]} fits.`
          : ' No configuration fits.'
      }`;
    case 'autobrakeLimited':
      return `The runway friction cannot give the ${BRAKING_NAMES[warning.braking]} deceleration.`;
  }
}
