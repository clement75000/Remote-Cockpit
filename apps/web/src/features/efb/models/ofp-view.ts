import type { Ofp } from '@remote-cockpit/domain';
import { formatMass } from '../../../shared/format/units';
import type { MassUnit } from '../../../shared/state/preferences-store';

/** Pure OFP display: the figures in the words and units a pilot reads on a loadsheet. */

/** `0:55`, `2:05`. */
export function formatDuration(minutes: number | null): string {
  if (minutes === null) return '—';
  const m = Math.max(0, Math.round(minutes));
  return `${String(Math.floor(m / 60))}:${String(m % 60).padStart(2, '0')}`;
}

/** `14:05Z`. */
export function formatUtc(epochMs: number | null): string {
  if (epochMs === null) return '—';
  const date = new Date(epochMs);
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}Z`;
}

/** `12 kt tailwind`, `8 kt headwind`, `Calm`. */
export function formatWindComponent(kt: number | null): string {
  if (kt === null) return '—';
  if (Math.round(kt) === 0) return 'Nil';
  return `${String(Math.abs(Math.round(kt)))} kt ${kt > 0 ? 'tailwind' : 'headwind'}`;
}

export interface FigureRow {
  readonly label: string;
  readonly value: string;
}

/** Fuel plan, in the order of the OFP. */
export function fuelRows(fuel: Ofp['fuel'], unit: MassUnit): FigureRow[] {
  return [
    ['Trip', fuel.tripKg],
    ['Contingency', fuel.contingencyKg],
    ['Alternate', fuel.alternateKg],
    ['Final reserve', fuel.finalReserveKg],
    ['Extra', fuel.extraKg],
    ['Min takeoff', fuel.minTakeoffKg],
    ['Taxi', fuel.taxiKg],
    ['Block', fuel.blockKg],
    ['Takeoff', fuel.takeoffKg],
    ['Landing', fuel.landingKg],
  ].flatMap(([label, value]) =>
    typeof label === 'string' && typeof value === 'number'
      ? [{ label, value: formatMass(value, unit) }]
      : [],
  );
}

export interface WeightRow {
  readonly label: string;
  readonly planned: string;
  readonly max: string;
  /** Planned above the structural limit. */
  readonly over: boolean;
}

export function weightRows(weights: Ofp['weights'], unit: MassUnit): WeightRow[] {
  const row = (label: string, planned: number | null, max: number | null): WeightRow[] =>
    planned === null && max === null
      ? []
      : [
          {
            label,
            planned: formatMass(planned, unit),
            max: formatMass(max, unit),
            over: planned !== null && max !== null && planned > max,
          },
        ];
  return [
    ...row('Zero fuel', weights.zeroFuelKg, weights.maxZeroFuelKg),
    ...row('Takeoff', weights.takeoffKg, weights.maxTakeoffKg),
    ...row('Landing', weights.landingKg, weights.maxLandingKg),
  ];
}
