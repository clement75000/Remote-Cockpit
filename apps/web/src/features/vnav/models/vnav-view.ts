import { assertNever, type VerticalProfileDto, type VnavStatusDto } from '@remote-cockpit/shared';
import { formatAltitude, formatFlightLevel } from '../../../shared/format/aviation-format';

/**
 * VNAV view models (FR-NAV-10..12): pilot wording for the advice, deviation and markers. Pure.
 * Everything shown is ADVISORY: computed by the app, the aircraft FMS remains the authority.
 */
type Status = NonNullable<VnavStatusDto>;
export type Advice = Status['advice'];
export type Phase = Status['phase'];
type AltitudeConstraint = VerticalProfileDto['constraints'][number]['constraint'];

/** `caution` is amber (act on it), `normal` green (on path), `neutral` information only. */
export type Tone = 'normal' | 'caution' | 'neutral';

export const ADVICE_VIEW: Readonly<
  Record<Advice, { readonly label: string; readonly tone: Tone }>
> = {
  none: { label: 'NO ADVICE', tone: 'neutral' },
  climb: { label: 'CLIMB', tone: 'neutral' },
  cruise: { label: 'CRUISE', tone: 'neutral' },
  descendNow: { label: 'DESCEND NOW', tone: 'caution' },
  onPath: { label: 'ON PATH', tone: 'normal' },
  high: { label: 'HIGH: INCREASE V/S', tone: 'caution' },
  expedite: { label: 'EXPEDITE: SPEEDBRAKES', tone: 'caution' },
  low: { label: 'LOW: REDUCE V/S', tone: 'caution' },
};

export const PHASE_LABEL: Readonly<Record<Phase, string>> = {
  preflight: 'PREFLIGHT',
  climb: 'CLIMB',
  cruise: 'CRUISE',
  descent: 'DESCENT',
  approach: 'APPROACH',
  landed: 'LANDED',
};

/** Flight level above 10,000 ft (`FL350`), feet below (`9 000`). */
export const formatLevel = (feet: number): string =>
  feet >= 10_000 ? formatFlightLevel(feet) : formatAltitude(feet);

/** As on the MCDU: `+FL100`, `-FL180`, `FL110-FL150`, `5 000`. */
export function formatAltitudeConstraint(constraint: AltitudeConstraint): string {
  switch (constraint.kind) {
    case 'altAt':
      return formatLevel(constraint.altitudeFt);
    case 'altAtOrAbove':
      return `+${formatLevel(constraint.altitudeFt)}`;
    case 'altAtOrBelow':
      return `-${formatLevel(constraint.altitudeFt)}`;
    case 'altWindow':
      return `${formatLevel(constraint.lowerFt)}-${formatLevel(constraint.upperFt)}`;
  }
}

/** Deviations beyond this are shown in amber (W-4). */
export const DEVIATION_CAUTION_FT = 500;

export interface DeviationView {
  /** Signed number only, e.g. `+1 060`: the large readout value. */
  readonly text: string;
  /** Unit with the sense, e.g. `ft HIGH`: small, so a long deviation never overflows. */
  readonly unit: string;
  readonly spokenUnit: string;
  readonly tone: Tone;
}

export function deviationView(deviationFt: number): DeviationView {
  const rounded = Math.round(deviationFt / 10) * 10;
  const caution = Math.abs(rounded) > DEVIATION_CAUTION_FT;
  if (rounded === 0) return { text: '0', unit: 'ft', spokenUnit: 'feet', tone: 'normal' };
  const high = rounded > 0;
  return {
    text: `${high ? '+' : '-'}${formatAltitude(Math.abs(rounded))}`,
    unit: high ? 'ft HIGH' : 'ft LOW',
    spokenUnit: high ? 'feet high' : 'feet low',
    tone: caution ? 'caution' : 'normal',
  };
}

/** `TOD 12 NM`, `TOD passed` */
export const formatDistanceTo = (nm: number): string =>
  nm > 0 ? `${nm.toFixed(nm < 10 ? 1 : 0)} NM` : 'passed';

/**
 * Distance column of the profile table. With a live aircraft position it is the distance from
 * the aircraft (`TO GO`, same rule as the TO T/D readout); without one, the distance from the
 * departure (`FROM DEP`), so the column never reads like a contradiction of the readouts.
 */
export function pointDistanceView(aircraftDistanceFromOriginNm: number | null): {
  readonly header: string;
  readonly format: (pointDistanceFromOriginNm: number) => string;
} {
  if (aircraftDistanceFromOriginNm === null)
    return { header: 'FROM DEP', format: (at) => `${at.toFixed(0)} NM` };
  return {
    header: 'TO GO',
    format: (at) => formatDistanceTo(at - aircraftDistanceFromOriginNm),
  };
}

type ReferenceSource = NonNullable<VerticalProfileDto['reference']>['source'];

/** Short name of the plan source that computed the reference T/C and T/D: `FMS`, `SimBrief`. */
export function referenceSourceLabel(source: ReferenceSource): string {
  switch (source) {
    case 'fms':
      return 'FMS';
    case 'simbrief':
      return 'SimBrief';
    case 'planFile':
      return 'Plan';
    default:
      return assertNever(source);
  }
}

/**
 * The plan source's own T/D against the computed one, e.g. `FMS T/D 1.4 NM before computed`.
 * `null` when the source gave no T/D.
 */
export function referenceSummary(profile: VerticalProfileDto): string | null {
  const ref = profile.reference;
  const deltaNm = ref?.todDeltaNm ?? null;
  if (!ref || deltaNm === null) return null;
  const source = referenceSourceLabel(ref.source);
  const delta = Math.abs(deltaNm);
  if (delta < 0.05) return `${source} T/D matches the computed T/D`;
  // Positive delta: the computed TOD is later, i.e. the source's T/D comes first.
  const where = deltaNm > 0 ? 'before' : 'after';
  return `${source} T/D ${delta.toFixed(1)} NM ${where} the computed T/D`;
}

/** Why no profile is shown, in words the pilot can act on. */
export const NO_PROFILE_TEXT = {
  noPlan: 'No flight plan. Load one on the F-PLN page to see the vertical profile.',
  noProfile:
    'The vertical profile cannot be computed for this plan: it needs a cruise altitude and a route.',
} as const;

/** Accessible summary of the profile, for the side view and the 3D view alike. */
export function describeProfile(profile: VerticalProfileDto, status: VnavStatusDto): string {
  const toGo = (nm: number) => Math.round(profile.totalDistanceNm - nm);
  const parts = [
    `Computed vertical profile, advisory. Cruise ${formatLevel(profile.cruiseAltitudeFt)}`,
    `top of climb ${String(toGo(profile.toc.distanceFromOriginNm))} nautical miles to go`,
    `top of descent ${String(toGo(profile.tod.distanceFromOriginNm))} nautical miles to go`,
    `bottom of descent at ${formatLevel(profile.bod.altitudeFt)}`,
  ];
  if (status)
    parts.push(
      `aircraft ${String(Math.round(profile.totalDistanceNm - status.distanceFromOriginNm))} nautical miles to go`,
    );
  return `${parts.join(', ')}.`;
}
