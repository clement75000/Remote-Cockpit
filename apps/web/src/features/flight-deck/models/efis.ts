import {
  BARO_MAX_HPA,
  BARO_MIN_HPA,
  hectopascals,
  percent,
  type BaroUnit,
  type DisplayId,
  type EcamButton,
  type PanelLightId,
  type EfisSide,
  type Hectopascals,
  type NdFilter,
  type NdMode,
  type NdRange,
  type NavaidMode,
  ND_RANGES,
  type RadarMode,
  type RadarSys,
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

/** Pedestal and glareshield lighting knobs, as on the EFIS page. */
export const MAIN_PANEL_LIGHTS: readonly Labelled<PanelLightId>[] = [
  { id: 'floodMainPanel', label: 'FLOOD LT MAIN PNL', name: 'Main panel flood light' },
  {
    id: 'integMainPanel',
    label: 'INTEG LT MAIN PNL & PED',
    name: 'Main panel and pedestal integral lighting',
  },
  { id: 'floodPedestal', label: 'FLOOD LT PED', name: 'Pedestal flood light' },
];

/** One turn of a brightness knob on the tablet, in %. */
export const BRIGHTNESS_STEP = 10;

/** The setting after a turn: whole percent, kept within 0-100 %. */
export const brightnessAfter = (currentPercent: number, delta: number): Percent =>
  percent(Math.min(100, Math.max(0, Math.round(currentPercent) + delta)));

/** ND overlay pushbuttons left of ARPT, as on the EFIS control panel; at most one lit. */
export const ND_FILTER_BUTTONS: readonly Labelled<Exclude<NdFilter, 'none'>>[] = [
  { id: 'cstr', label: 'CSTR', name: 'constraints' },
  { id: 'wpt', label: 'WPT', name: 'waypoints' },
  { id: 'vord', label: 'VOR.D', name: 'VOR/DME stations' },
  { id: 'ndb', label: 'NDB', name: 'NDB stations' },
];

/** Pressing the lit button turns it off; pressing another one replaces it. */
export const ndFilterAfter = (current: NdFilter, pressed: NdFilter): NdFilter =>
  current === pressed ? 'none' : pressed;

export const RADAR_SYS_OPTIONS: readonly SwitchOption<RadarSys>[] = [
  { value: 'sys1', label: '1' },
  { value: 'off', label: 'OFF' },
  { value: 'sys2', label: '2' },
];
export const RADAR_MODE_OPTIONS: readonly SwitchOption<RadarMode>[] = [
  { value: 'wx', label: 'WX' },
  { value: 'wxT', label: 'WX+T' },
  { value: 'turb', label: 'TURB' },
  { value: 'map', label: 'MAP' },
];
export const OFF_AUTO_OPTIONS: readonly SwitchOption<'off' | 'auto'>[] = [
  { value: 'off', label: 'OFF' },
  { value: 'auto', label: 'AUTO' },
];

/** ECAM control panel keys, row by row as on the pedestal. */
export const ECAM_KEY_ROWS: readonly (readonly Labelled<EcamButton>[])[] = [
  [
    { id: 'toConfig', label: 'T.O CONFIG', name: 'Takeoff configuration test' },
    { id: 'emerCanc', label: 'EMER CANC', name: 'Emergency cancel' },
  ],
  [
    { id: 'eng', label: 'ENG', name: 'Engine page' },
    { id: 'bleed', label: 'BLEED', name: 'Bleed page' },
    { id: 'press', label: 'PRESS', name: 'Cabin pressure page' },
    { id: 'elec', label: 'ELEC', name: 'Electrical page' },
    { id: 'hyd', label: 'HYD', name: 'Hydraulic page' },
    { id: 'fuel', label: 'FUEL', name: 'Fuel page' },
  ],
  [
    { id: 'apu', label: 'APU', name: 'APU page' },
    { id: 'cond', label: 'COND', name: 'Air conditioning page' },
    { id: 'door', label: 'DOOR', name: 'Doors and oxygen page' },
    { id: 'wheel', label: 'WHEEL', name: 'Wheel page' },
    { id: 'fctl', label: 'F CTL', name: 'Flight controls page' },
    { id: 'all', label: 'ALL', name: 'Cycle all pages' },
  ],
  [
    { id: 'clr', label: 'CLR', name: 'Clear the ECAM message' },
    { id: 'sts', label: 'STS', name: 'Status page' },
    { id: 'rcl', label: 'RCL', name: 'Recall cleared messages' },
  ],
];
export const ECAM_KEYS: readonly Labelled<EcamButton>[] = ECAM_KEY_ROWS.flat();

/**
 * The QNH after one detent of the baro knob: 1 hPa, or 0.01 inHg, in the unit the window shows.
 * Kept within the domain range; `null` when the window shows STD.
 */
export function baroAfter(
  baroHpa: number | null,
  unit: BaroUnit,
  direction: -1 | 1,
): Hectopascals | null {
  if (baroHpa === null) return null;
  const next =
    unit === 'hPa'
      ? Math.round(baroHpa) + direction
      : ((Math.round((baroHpa / HPA_PER_INHG) * 100) + direction) / 100) * HPA_PER_INHG;
  return hectopascals(Math.min(BARO_MAX_HPA, Math.max(BARO_MIN_HPA, next)));
}

/** ND range knob detents, as printed: the value is the range in NM. */
export const ND_RANGE_OPTIONS: readonly SwitchOption<string>[] = ND_RANGES.map((range) => ({
  value: String(range),
  label: String(range),
}));

/** The range a knob detent stands for; `null` for anything that is not one. */
export const ndRangeOf = (value: string): NdRange | null =>
  ND_RANGES.find((range) => String(range) === value) ?? null;

/** ADF / OFF / VOR switch positions, left to right as on the panel. */
export const NAVAID_POSITIONS: readonly SwitchOption<NavaidMode>[] = [
  { value: 'adf', label: 'ADF' },
  { value: 'off', label: 'OFF' },
  { value: 'vor', label: 'VOR' },
];
