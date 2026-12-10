import { ftToM, lengthFromM } from '../../../shared/format/units';
import type { LengthUnit } from '../../../shared/state/preferences-store';
import type { AircraftTypeId } from '@remote-cockpit/domain';
import {
  computeLandingDto,
  computeTakeoffDto,
  type LandingBraking,
  type RunwayConditionCode,
} from '@remote-cockpit/performance';
import {
  landingRequestSchema,
  takeoffRequestSchema,
  type LandingResultDto,
  type TakeoffResultDto,
} from '@remote-cockpit/shared';
import type { z } from 'zod';
import {
  landingRequestOf,
  takeoffRequestOf,
  type LandingDraft,
  type TakeoffDraft,
} from './performance-draft';

export type Computation<T> =
  | { readonly kind: 'result'; readonly result: T }
  /** An entry is out of range: no result is shown rather than a wrong one. */
  | { readonly kind: 'invalid'; readonly message: string }
  | { readonly kind: 'noData' };

/** The entry names of the request paths, for "check the entries" messages. */
const ENTRY_NAMES: Readonly<Record<string, string>> = {
  weightKg: 'weight (30 000-120 000 kg)',
  lengthM: 'runway length (300-7000 m)',
  clearwayM: 'clearway (0-3000 m)',
  stopwayM: 'stopway (0-1000 m)',
  displacedThresholdM: 'displaced threshold (0-3000 m)',
  headingTrue: 'runway heading (0-360°)',
  elevationFt: 'elevation (-1500-15 000 ft)',
  slopePercent: 'slope (-3 to +3 %)',
  windDirectionTrue: 'wind direction (0-360°)',
  windSpeedKt: 'wind speed (0-100 kt)',
  oatC: 'OAT (-60 to +60 °C)',
  qnhHpa: 'QNH (900-1080 hPa)',
};

function invalid(error: z.ZodError): { kind: 'invalid'; message: string } {
  const names = error.issues.map((issue) => {
    const key = issue.path.at(-1);
    return (typeof key === 'string' ? ENTRY_NAMES[key] : undefined) ?? 'entries';
  });
  return { kind: 'invalid', message: `Check the ${[...new Set(names)].join(', ')}.` };
}

/** The takeoff of the entries, computed locally with the pure performance core (ADR-0018). */
export function takeoffComputation(
  draft: TakeoffDraft,
  aircraftType: AircraftTypeId,
): Computation<TakeoffResultDto> {
  const request = takeoffRequestSchema.safeParse(takeoffRequestOf(draft));
  if (!request.success) return invalid(request.error);
  const result = computeTakeoffDto(request.data, aircraftType);
  return result ? { kind: 'result', result } : { kind: 'noData' };
}

export function landingComputation(
  draft: LandingDraft,
  aircraftType: AircraftTypeId,
): Computation<LandingResultDto> {
  const request = landingRequestSchema.safeParse(landingRequestOf(draft));
  if (!request.success) return invalid(request.error);
  const result = computeLandingDto(request.data, aircraftType);
  return result ? { kind: 'result', result } : { kind: 'noData' };
}

export const RUNWAY_CONDITION_LABELS: Readonly<Record<RunwayConditionCode, string>> = {
  6: 'DRY',
  5: 'WET',
  4: 'GOOD/MED',
  3: 'MEDIUM',
  2: 'MED/POOR',
  1: 'POOR',
};

export const BRAKING_LABELS: Readonly<Record<LandingBraking, string>> = {
  LO: 'LO',
  MED: 'MED',
  MAX: 'MAX MAN',
};

export const formatMeters = (value: number, unit: LengthUnit = 'm'): string =>
  value >= 99_999 ? '—' : `${String(lengthFromM(value, unit))} ${unit}`;

export const formatSigned = (value: number, unit: string): string =>
  `${value > 0 ? '+' : value < 0 ? '−' : ''}${String(Math.abs(Math.round(value)))} ${unit}`;

/** "HW 12 kt · XW 5 kt R" / "TW 3 kt · XW 0 kt". */
export function formatWind(headwindKt: number, crosswindKt: number): string {
  const along = headwindKt < 0 ? `TW ${String(-headwindKt)} kt` : `HW ${String(headwindKt)} kt`;
  const side = crosswindKt === 0 ? '' : crosswindKt > 0 ? ' R' : ' L';
  return `${along} · XW ${String(Math.abs(crosswindKt))} kt${side}`;
}

/** Inputs as a one-line record, for the "computed for" line (FR-OPS-06). */
export function inputsLine(draft: TakeoffDraft | LandingDraft, unit: LengthUnit = 'm'): string {
  const elevation = unit === 'm' ? Math.round(ftToM(draft.elevationFt)) : draft.elevationFt;
  const where = draft.place ? `${draft.place} · ` : '';
  // Only what the page's model uses: clearway and stopway for takeoff, the threshold for landing.
  const declared = (
    'braking' in draft
      ? [{ label: 'DTHR', value: draft.displacedThresholdM }]
      : [
          { label: 'CWY', value: draft.clearwayM },
          { label: 'SWY', value: draft.stopwayM },
        ]
  )
    .filter((entry) => entry.value > 0)
    .map((entry) => ` · ${entry.label} ${formatMeters(entry.value, unit)}`)
    .join('');
  return `${where}${formatMeters(draft.lengthM, unit)}${declared} · HDG ${String(draft.headingTrue)}°T · ${String(elevation)} ${unit} · SLOPE ${String(draft.slopePercent)} % · ${RUNWAY_CONDITION_LABELS[draft.condition]} · WIND ${String(draft.windDirectionTrue)}°/${String(draft.windSpeedKt)} kt · OAT ${String(draft.oatC)} °C · QNH ${String(draft.qnhHpa)}`;
}

/** Two-position switches (PACKS, REVERSERS) as selector options. */
export const ON_OFF_OPTIONS = [
  { value: 'on', label: 'ON' },
  { value: 'off', label: 'OFF' },
] as const;
