import type { Constraint, LegSegment } from '@remote-cockpit/domain';
import { formatFlightLevel } from '../../../shared/format/aviation-format';

/**
 * Flight plan wording, MCDU style: flight levels above 10,000 ft (`FL350`), altitudes below in
 * feet, constraints prefixed `+` (at or above) and `-` (at or below).
 */
export function formatAltitude(feet: number | null): string {
  if (feet === null) return '—';
  if (feet >= 10_000) return formatFlightLevel(feet);
  return `${Math.round(feet).toLocaleString('en-US')} ft`;
}

const altitudeShort = (feet: number): string =>
  feet >= 10_000 ? formatFlightLevel(feet) : String(Math.round(feet));

export function formatConstraint(constraint: Constraint): string {
  switch (constraint.kind) {
    case 'altAt':
      return altitudeShort(constraint.altitudeFt);
    case 'altAtOrAbove':
      return `+${altitudeShort(constraint.altitudeFt)}`;
    case 'altAtOrBelow':
      return `-${altitudeShort(constraint.altitudeFt)}`;
    case 'altWindow':
      return `+${altitudeShort(constraint.lowerFt)}/-${altitudeShort(constraint.upperFt)}`;
    case 'speedAtOrBelow':
      return `≤${String(constraint.speedKt)} kt`;
    case 'speedAtOrAbove':
      return `≥${String(constraint.speedKt)} kt`;
    case 'speedAt':
      return `${String(constraint.speedKt)} kt`;
  }
}

export const SEGMENT_LABEL: Readonly<Record<LegSegment, string>> = {
  sid: 'SID',
  enroute: 'ENR',
  star: 'STAR',
  approach: 'APP',
  destination: 'DEST',
  missedApproach: 'MISSED',
};

/** Leg types that end at an altitude or a course rather than a fix: the MCDU shows `(1900)`. */
const PSEUDO_FIX_LEGS = new Set(['CA', 'VA', 'FA', 'CI', 'VI', 'CD', 'VD', 'CR', 'VR']);
/** Vector legs (manual termination): no end point, nothing to draw. */
const VECTOR_LEGS = new Set(['FM', 'VM']);
export const isVectorLeg = (legType: string | null): boolean =>
  legType !== null && VECTOR_LEGS.has(legType);

export function legIdent(ident: string, legType: string | null): string {
  return legType && PSEUDO_FIX_LEGS.has(legType) ? `(${ident})` : ident;
}

/** `754` s → `12:34` (min:s), the way an ETE is read. */
export function formatDuration(seconds: number | null): string | null {
  if (seconds === null) return null;
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60)
    return `${String(Math.floor(minutes / 60))}h${String(minutes % 60).padStart(2, '0')}`;
  return `${String(minutes)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;
}

export interface ActiveWaypoint {
  /** MCDU-style ident of the TO waypoint, e.g. `LACOU` or `(1900)`. */
  readonly ident: string;
  readonly distanceNm: number;
  /** min:s or `1h05`; `null` when the ground speed is too low for an ETE. */
  readonly ete: string | null;
}

interface PlanLegs {
  readonly id: string;
  readonly legs: readonly {
    readonly to: { readonly ident: string };
    readonly legType: string | null;
  }[];
}
interface LegProgress {
  readonly planId: string;
  readonly activeLegIndex: number;
  readonly distanceToNextNm: number;
  readonly timeToNextS: number | null;
  readonly complete: boolean;
}

/** The waypoint the aircraft is flying to, or `null` with no matching plan or once complete. */
export function activeWaypoint(
  plan: PlanLegs | null,
  progress: LegProgress | null,
): ActiveWaypoint | null {
  if (!plan || progress?.planId !== plan.id || progress.complete) return null;
  const leg = plan.legs[progress.activeLegIndex];
  if (!leg) return null;
  return {
    ident: legIdent(leg.to.ident, leg.legType),
    distanceNm: progress.distanceToNextNm,
    ete: formatDuration(progress.timeToNextS),
  };
}
