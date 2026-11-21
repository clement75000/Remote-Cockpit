import type { VerticalProfileDto, VnavStatusDto } from '@remote-cockpit/shared';
import { formatAltitude } from '../../../shared/format/aviation-format';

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
  feet >= 10_000 ? `FL${String(Math.round(feet / 100)).padStart(3, '0')}` : formatAltitude(feet);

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

export function deviationView(deviationFt: number): { readonly text: string; readonly tone: Tone } {
  const rounded = Math.round(deviationFt / 10) * 10;
  const caution = Math.abs(rounded) > DEVIATION_CAUTION_FT;
  if (rounded === 0) return { text: '0', tone: 'normal' };
  const sign = rounded > 0 ? '+' : '-';
  return {
    text: `${sign}${formatAltitude(Math.abs(rounded))} ${rounded > 0 ? 'HIGH' : 'LOW'}`,
    tone: caution ? 'caution' : 'normal',
  };
}

/** `TOD 12 NM`, `TOD passed` */
export const formatDistanceTo = (nm: number): string =>
  nm > 0 ? `${nm.toFixed(nm < 10 ? 1 : 0)} NM` : 'passed';

/**
 * The plan source's own T/D against the computed one, e.g. `FMS T/D 1.4 NM before computed`.
 * `null` when the source gave no T/D.
 */
export function referenceSummary(profile: VerticalProfileDto): string | null {
  const ref = profile.reference;
  const deltaNm = ref?.todDeltaNm ?? null;
  if (!ref || deltaNm === null) return null;
  const source = ref.source === 'fms' ? 'FMS' : ref.source === 'simbrief' ? 'SimBrief' : 'Plan';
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
