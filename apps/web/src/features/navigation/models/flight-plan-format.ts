import type { Constraint, LegSegment } from '@remote-cockpit/domain';

/**
 * Flight plan wording, MCDU style: flight levels above 10,000 ft (`FL350`), altitudes below in
 * feet, constraints prefixed `+` (at or above) and `-` (at or below).
 */
export function formatAltitude(feet: number | null): string {
  if (feet === null) return '—';
  if (feet >= 10_000) return `FL${String(Math.round(feet / 100)).padStart(3, '0')}`;
  return `${Math.round(feet).toLocaleString('en-US')} ft`;
}

const altitudeShort = (feet: number): string =>
  feet >= 10_000
    ? `FL${String(Math.round(feet / 100)).padStart(3, '0')}`
    : String(Math.round(feet));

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
export const VECTOR_LEGS = new Set(['FM', 'VM']);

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
