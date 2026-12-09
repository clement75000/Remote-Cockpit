import { METERS_PER_FOOT } from '@remote-cockpit/domain';
import type { LengthUnit, MassUnit } from '../state/preferences-store';

/**
 * Display units chosen by the pilot (kg/lb, m/ft). Data stays in kg and metres everywhere; only
 * what is shown and typed is converted, at the edge.
 */
export const KG_PER_LB = 0.45359237;
export const M_PER_FT = METERS_PER_FOOT;

const THIN_SPACE = ' ';
const group = (value: number): string =>
  `${value < 0 ? '−' : ''}${String(Math.abs(Math.round(value))).replace(/\B(?=(\d{3})+(?!\d))/g, THIN_SPACE)}`;

/** kg → the display unit, rounded. */
export const massFromKg = (kg: number, unit: MassUnit): number =>
  Math.round(unit === 'kg' ? kg : kg / KG_PER_LB);
/** A value typed in the display unit → kg. */
export const massToKg = (value: number, unit: MassUnit): number =>
  unit === 'kg' ? value : value * KG_PER_LB;
/** m → the display unit, rounded. */
export const lengthFromM = (m: number, unit: LengthUnit): number =>
  Math.round(unit === 'm' ? m : m / M_PER_FT);
export const lengthToM = (value: number, unit: LengthUnit): number =>
  unit === 'm' ? value : value * M_PER_FT;
export const ftToM = (ft: number): number => ft * M_PER_FT;

/** `6 000 kg`, `13 228 lb`; `—` when absent. */
export function formatMass(kg: number | null, unit: MassUnit): string {
  return kg === null ? '—' : `${group(massFromKg(kg, unit))} ${unit}`;
}

/** Digits only (`6 000`), for tables whose header names the unit. */
export const formatMassValue = (kg: number, unit: MassUnit): string => group(massFromKg(kg, unit));

/** `2 400 m`, `7 874 ft`; `—` when absent. */
export function formatLength(m: number | null, unit: LengthUnit): string {
  return m === null ? '—' : `${group(lengthFromM(m, unit))} ${unit}`;
}

export const formatLengthValue = (m: number, unit: LengthUnit): string =>
  group(lengthFromM(m, unit));
