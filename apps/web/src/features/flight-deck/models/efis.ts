import {
  BARO_MAX_HPA,
  BARO_MIN_HPA,
  hectopascals,
  percent,
  type BaroUnit,
  type DisplayId,
  type EfisSide,
  type Hectopascals,
  type NdMode,
  type Percent,
} from '@remote-cockpit/domain';
import type { SwitchOption } from '@remote-cockpit/ui';
import type { Labelled } from './overhead';

export const HPA_PER_INHG = 33.8639;

export const EFIS_SIDES: readonly Labelled<EfisSide>[] = [
  { id: 'capt', label: 'EFIS CAPT', name: 'Captain' },
  { id: 'fo', label: 'EFIS F/O', name: 'First officer' },
];

export const BARO_MODE_OPTIONS: readonly SwitchOption<'std' | 'qnh'>[] = [
  { value: 'std', label: 'STD' },
  { value: 'qnh', label: 'QNH' },
];
export const BARO_UNIT_OPTIONS: readonly SwitchOption<BaroUnit>[] = [
  { value: 'inHg', label: 'inHg' },
  { value: 'hPa', label: 'hPa' },
];
export const ND_MODE_OPTIONS: readonly SwitchOption<NdMode>[] = [
  { value: 'roseLs', label: 'LS' },
  { value: 'roseVor', label: 'VOR' },
  { value: 'roseNav', label: 'NAV' },
  { value: 'arc', label: 'ARC' },
  { value: 'plan', label: 'PLAN' },
];

/** The baro window as the pilot reads it: "STD", "1013" or "29.92". */
export function formatBaro(baroHpa: number | null, unit: BaroUnit): string {
  if (baroHpa === null) return 'STD';
  return unit === 'hPa' ? String(Math.round(baroHpa)) : (baroHpa / HPA_PER_INHG).toFixed(2);
}

export type BaroInput =
  | { readonly ok: true; readonly pressure: Hectopascals }
  | { readonly ok: false; readonly message: string };

/**
 * What the pilot types, in the unit the window shows: "1013" hPa, or "29.92" / "2992" inHg.
 * Validated with the domain range the server applies.
 */
export function parseBaro(text: string, unit: BaroUnit): BaroInput {
  const compact = text.trim().replace(',', '.');
  if (unit === 'hPa') {
    if (!/^\d{3,4}$/.test(compact)) return { ok: false, message: 'Type hPa, e.g. 1013.' };
    return inRange(Number(compact));
  }
  const match = /^(\d{2})\.?(\d{2})$/.exec(compact);
  if (!match) return { ok: false, message: 'Type inHg, e.g. 29.92.' };
  const [, whole = '', hundredths = ''] = match;
  return inRange(Number(`${whole}.${hundredths}`) * HPA_PER_INHG);
}

function inRange(hpa: number): BaroInput {
  return hpa >= BARO_MIN_HPA && hpa <= BARO_MAX_HPA
    ? { ok: true, pressure: hectopascals(hpa) }
    : { ok: false, message: 'Out of range: 745-1100 hPa (22.00-32.48 inHg).' };
}

export const DISPLAYS: readonly Labelled<DisplayId>[] = [
  { id: 'captPfd', label: 'CAPT PFD', name: "Captain's PFD brightness" },
  { id: 'captNd', label: 'CAPT ND', name: "Captain's ND brightness" },
  { id: 'foPfd', label: 'F/O PFD', name: "First officer's PFD brightness" },
  { id: 'foNd', label: 'F/O ND', name: "First officer's ND brightness" },
  { id: 'ecamUpper', label: 'UPPER ECAM', name: 'Upper ECAM brightness' },
  { id: 'ecamLower', label: 'LOWER ECAM', name: 'Lower ECAM brightness' },
];

/** One turn of a brightness knob on the tablet, in %. */
export const BRIGHTNESS_STEP = 10;

/** The setting after a turn: whole percent, kept within 0-100 %. */
export const brightnessAfter = (currentPercent: number, delta: number): Percent =>
  percent(Math.min(100, Math.max(0, Math.round(currentPercent) + delta)));
