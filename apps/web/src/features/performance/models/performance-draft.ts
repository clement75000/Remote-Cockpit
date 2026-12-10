import type {
  AntiIce,
  LandingBraking,
  LandingConf,
  RunwayConditionCode,
  TakeoffConf,
} from '@remote-cockpit/performance';
import type { LandingRequest, TakeoffRequest } from '@remote-cockpit/shared';

/** Runway and weather entries, shared by the takeoff and landing pages. */
export interface EnvironmentDraft {
  /** What the entries describe, e.g. "LFPG 27L"; `null` when typed by hand. */
  readonly place: string | null;
  readonly lengthM: number;
  /** Takeoff only: TODA = TORA + clearway (ADR-0018 amendment 1). */
  readonly clearwayM: number;
  /** Takeoff only: ASDA = TORA + stopway. */
  readonly stopwayM: number;
  /** Landing only: LDA = length − displaced threshold. */
  readonly displacedThresholdM: number;
  readonly headingTrue: number;
  readonly elevationFt: number;
  readonly slopePercent: number;
  readonly condition: RunwayConditionCode;
  readonly windDirectionTrue: number;
  readonly windSpeedKt: number;
  readonly oatC: number;
  readonly qnhHpa: number;
}

export interface TakeoffDraft extends EnvironmentDraft {
  readonly weightKg: number;
  readonly conf: TakeoffConf;
  readonly antiIce: AntiIce;
  readonly packs: boolean;
}

export interface LandingDraft extends EnvironmentDraft {
  readonly weightKg: number;
  readonly conf: LandingConf;
  readonly braking: LandingBraking;
  readonly reversers: boolean;
}

export type NumericField = keyof Omit<EnvironmentDraft, 'place' | 'condition'> | 'weightKg';

export interface NumericFieldSpec {
  readonly field: NumericField;
  readonly label: string;
  readonly unit: string;
  readonly step: number;
  /** Decimals shown and accepted. */
  readonly decimals: number;
}

const field = (
  name: NumericField,
  label: string,
  unit: string,
  step: number,
  decimals = 0,
): NumericFieldSpec => ({ field: name, label, unit, step, decimals });

/** The entries that are lengths, kept in m and shown in the pilot's length unit. */
export const LENGTH_FIELDS: ReadonlySet<NumericField> = new Set<NumericField>([
  'lengthM',
  'clearwayM',
  'stopwayM',
  'displacedThresholdM',
]);

const RUNWAY_COMMON: readonly NumericFieldSpec[] = [
  field('headingTrue', 'RWY HDG', '°T', 1),
  field('elevationFt', 'ELEVATION', 'ft', 10),
  field('slopePercent', 'SLOPE', '%', 0.1, 1),
];

/** The runway entries of each page, in the order a pilot reads them off the chart. */
export const RUNWAY_FIELDS: Readonly<Record<'takeoff' | 'landing', readonly NumericFieldSpec[]>> = {
  takeoff: [
    field('lengthM', 'RWY LENGTH', 'm', 50),
    field('clearwayM', 'CLEARWAY', 'm', 10),
    field('stopwayM', 'STOPWAY', 'm', 10),
    ...RUNWAY_COMMON,
  ],
  landing: [
    field('lengthM', 'RWY LENGTH', 'm', 50),
    field('displacedThresholdM', 'DISPL THR', 'm', 10),
    ...RUNWAY_COMMON,
  ],
};

/** The weather entries, in METAR order. */
export const WEATHER_FIELDS: readonly NumericFieldSpec[] = [
  field('windDirectionTrue', 'WIND DIR', '°T', 10),
  field('windSpeedKt', 'WIND SPD', 'kt', 1),
  field('oatC', 'OAT', '°C', 1),
  field('qnhHpa', 'QNH', 'hPa', 1),
];

export const WEIGHT_FIELD: Readonly<Record<'takeoff' | 'landing', NumericFieldSpec>> = {
  takeoff: field('weightKg', 'TOW', 'kg', 100),
  landing: field('weightKg', 'LW', 'kg', 100),
};

/** A typed entry, or `null` while it is not a number yet ("-", "1."). */
export function parseNumber(text: string, decimals: number): number | null {
  const trimmed = text.trim().replace(',', '.');
  const pattern = decimals > 0 ? /^-?\d+(\.\d*)?$/ : /^-?\d+$/;
  if (!pattern.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

/** Rounds a stepped or typed value to the field's precision (0.1 + 0.2 is 0.3). */
export const roundTo = (value: number, decimals: number): number => Number(value.toFixed(decimals));

const ENVIRONMENT: EnvironmentDraft = {
  place: null,
  lengthM: 3_000,
  clearwayM: 0,
  stopwayM: 0,
  displacedThresholdM: 0,
  headingTrue: 90,
  elevationFt: 0,
  slopePercent: 0,
  condition: 6,
  windDirectionTrue: 90,
  windSpeedKt: 0,
  oatC: 15,
  qnhHpa: 1013,
};

export const DEFAULT_TAKEOFF_DRAFT: TakeoffDraft = {
  ...ENVIRONMENT,
  weightKg: 70_000,
  conf: '1+F',
  antiIce: 'off',
  packs: true,
};

export const DEFAULT_LANDING_DRAFT: LandingDraft = {
  ...ENVIRONMENT,
  weightKg: 64_000,
  conf: 'FULL',
  braking: 'MED',
  reversers: true,
};

const runwayOf = (draft: EnvironmentDraft) => ({
  lengthM: draft.lengthM,
  clearwayM: draft.clearwayM,
  stopwayM: draft.stopwayM,
  displacedThresholdM: draft.displacedThresholdM,
  headingTrue: draft.headingTrue,
  elevationFt: draft.elevationFt,
  slopePercent: draft.slopePercent,
  condition: draft.condition,
});

const weatherOf = (draft: EnvironmentDraft) => ({
  windDirectionTrue: draft.windDirectionTrue,
  windSpeedKt: draft.windSpeedKt,
  oatC: draft.oatC,
  qnhHpa: draft.qnhHpa,
});

export const takeoffRequestOf = (draft: TakeoffDraft): TakeoffRequest => ({
  weightKg: draft.weightKg,
  conf: draft.conf,
  runway: runwayOf(draft),
  weather: weatherOf(draft),
  antiIce: draft.antiIce,
  packs: draft.packs,
});

export const landingRequestOf = (draft: LandingDraft): LandingRequest => ({
  weightKg: draft.weightKg,
  conf: draft.conf,
  braking: draft.braking,
  reversers: draft.reversers,
  runway: runwayOf(draft),
  weather: weatherOf(draft),
});
