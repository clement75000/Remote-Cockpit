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

/**
 * What the EFIS baro LCD draws: "Std" when pulled to standard, dashes while the setting is
 * unknown, otherwise the setting as formatted for the unit shown.
 */
export function baroSegmentText(std: boolean, baroHpa: number | null, shown: string): string {
  if (std) return 'Std';
  return baroHpa === null ? '----' : shown;
}

/**
 * The simulator's sea-level pressure as a baro setting (what its "set altimeter" key, B, would
 * set), rounded to what the window can show; `null` while unknown or outside the domain range.
 */
export function simQnhSetting(simQnhHpa: number | null, unit: BaroUnit): Hectopascals | null {
  if (simQnhHpa === null || !Number.isFinite(simQnhHpa)) return null;
  const hpa =
    unit === 'hPa'
      ? Math.round(simQnhHpa)
      : (Math.round((simQnhHpa / HPA_PER_INHG) * 100) / 100) * HPA_PER_INHG;
  return hpa >= BARO_MIN_HPA && hpa <= BARO_MAX_HPA ? hectopascals(hpa) : null;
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

/** A brightness knob: its id, the legend printed above it (title, then subtitle) and its spoken name. */
export interface KnobLegend<Id extends string> {
  readonly id: Id;
  readonly title: string;
  readonly subtitle: string;
  readonly name: string;
}

/** The PFD and ND knobs of each pilot, as on the side consoles: PFD left, ND right. */
export const DISPLAY_SIDES: readonly {
  readonly side: string;
  readonly knobs: readonly KnobLegend<DisplayId>[];
}[] = [
  {
    side: 'CAPT',
    knobs: [
      { id: 'captPfd', title: 'PFD', subtitle: '', name: "Captain's PFD brightness" },
      { id: 'captNd', title: 'ND', subtitle: '', name: "Captain's ND brightness" },
    ],
  },
  {
    side: 'F/O',
    knobs: [
      { id: 'foPfd', title: 'PFD', subtitle: '', name: "First officer's PFD brightness" },
      { id: 'foNd', title: 'ND', subtitle: '', name: "First officer's ND brightness" },
    ],
  },
];

/** UPPER and LOWER DISPLAY knobs, on the left of the ECAM control panel. */
export const ECAM_DISPLAYS: readonly KnobLegend<DisplayId>[] = [
  { id: 'ecamUpper', title: 'UPPER', subtitle: 'DISPLAY', name: 'Upper ECAM brightness' },
  { id: 'ecamLower', title: 'LOWER', subtitle: 'DISPLAY', name: 'Lower ECAM brightness' },
];

/** FLOOD LT and INTEG LT knobs of the main panel and pedestal, as printed above each. */
export const MAIN_PANEL_LIGHTS: readonly KnobLegend<PanelLightId>[] = [
  {
    id: 'floodMainPanel',
    title: 'FLOOD LT',
    subtitle: 'MAIN PNL',
    name: 'Main panel flood light',
  },
  {
    id: 'integMainPanel',
    title: 'INTEG LT',
    subtitle: 'MAIN PNL & PED',
    name: 'Main panel and pedestal integral lighting',
  },
  { id: 'floodPedestal', title: 'FLOOD LT', subtitle: 'PED', name: 'Pedestal flood light' },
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
export const MULTISCAN_OPTIONS: readonly SwitchOption<'man' | 'auto'>[] = [
  { value: 'man', label: 'MAN' },
  { value: 'auto', label: 'AUTO' },
];
export const OFF_AUTO_OPTIONS: readonly SwitchOption<'off' | 'auto'>[] = [
  { value: 'off', label: 'OFF' },
  { value: 'auto', label: 'AUTO' },
];

const ecamKey = (id: EcamButton, label: string, name: string): Labelled<EcamButton> => ({
  id,
  label,
  name,
});
const CLR = ecamKey('clr', 'CLR', 'Clear the ECAM message');

/**
 * ECAM control panel keys where they sit on the pedestal: six columns, four rows. T.O CONFIG over
 * BLEED, EMER CANC over HYD, and a CLR key at each end of the bottom row (both clear the message).
 */
export const ECAM_KEY_LAYOUT: readonly {
  readonly key: Labelled<EcamButton>;
  readonly row: 1 | 2 | 3 | 4;
  readonly column: 1 | 2 | 3 | 4 | 5 | 6;
}[] = [
  { key: ecamKey('toConfig', 'T.O CONFIG', 'Takeoff configuration test'), row: 1, column: 2 },
  { key: ecamKey('emerCanc', 'EMER CANC', 'Emergency cancel'), row: 1, column: 5 },
  { key: ecamKey('eng', 'ENG', 'Engine page'), row: 2, column: 1 },
  { key: ecamKey('bleed', 'BLEED', 'Bleed page'), row: 2, column: 2 },
  { key: ecamKey('press', 'PRESS', 'Cabin pressure page'), row: 2, column: 3 },
  { key: ecamKey('elec', 'ELEC', 'Electrical page'), row: 2, column: 4 },
  { key: ecamKey('hyd', 'HYD', 'Hydraulic page'), row: 2, column: 5 },
  { key: ecamKey('fuel', 'FUEL', 'Fuel page'), row: 2, column: 6 },
  { key: ecamKey('apu', 'APU', 'APU page'), row: 3, column: 1 },
  { key: ecamKey('cond', 'COND', 'Air conditioning page'), row: 3, column: 2 },
  { key: ecamKey('door', 'DOOR', 'Doors and oxygen page'), row: 3, column: 3 },
  { key: ecamKey('wheel', 'WHEEL', 'Wheel page'), row: 3, column: 4 },
  { key: ecamKey('fctl', 'F CTL', 'Flight controls page'), row: 3, column: 5 },
  { key: ecamKey('all', 'ALL', 'Cycle all pages'), row: 3, column: 6 },
  { key: CLR, row: 4, column: 1 },
  { key: ecamKey('sts', 'STS', 'Status page'), row: 4, column: 3 },
  { key: ecamKey('rcl', 'RCL', 'Recall cleared messages'), row: 4, column: 4 },
  { key: { ...CLR, name: 'Clear the ECAM message (right)' }, row: 4, column: 6 },
];

/** Each ECAM key once (the two CLR keys are one key). */
export const ECAM_KEYS: readonly Labelled<EcamButton>[] = ECAM_KEY_LAYOUT.map(
  ({ key }) => key,
).filter((key, i, all) => all.findIndex(({ id }) => id === key.id) === i);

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
