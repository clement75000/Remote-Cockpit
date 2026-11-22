import {
  LANDING_ELEVATION_RANGE,
  feet,
  type Feet,
  type ManVsDirection,
  type TcasMode,
  type TcasTraffic,
  type TransponderMode,
} from '@remote-cockpit/domain';
import type { SwitchOption } from '@remote-cockpit/ui';

export const XPDR_SYSTEM_OPTIONS: readonly SwitchOption<'1' | '2'>[] = [
  { value: '1', label: '1' },
  { value: '2', label: '2' },
];
export const XPDR_MODE_OPTIONS: readonly SwitchOption<TransponderMode>[] = [
  { value: 'stby', label: 'STBY' },
  { value: 'auto', label: 'AUTO' },
  { value: 'on', label: 'ON' },
];
export const TCAS_MODE_OPTIONS: readonly SwitchOption<TcasMode>[] = [
  { value: 'stby', label: 'STBY' },
  { value: 'ta', label: 'TA' },
  { value: 'taRa', label: 'TA/RA' },
];
export const TCAS_TRAFFIC_OPTIONS: readonly SwitchOption<TcasTraffic>[] = [
  { value: 'thrt', label: 'THRT' },
  { value: 'all', label: 'ALL' },
  { value: 'abv', label: 'ABV' },
  { value: 'blw', label: 'BLW' },
];

// ── CABIN PRESS ──────────────────────────────────────────────────────────────

/** One click of the LDG ELEV knob on the tablet, ft. */
export const LDG_ELEV_STEP = 500;

/** The LDG ELEV knob after a click: AUTO sits below the lowest setting. */
export function landingElevationAfter(current: number | null, direction: 1 | -1): Feet | null {
  const { min, max } = LANDING_ELEVATION_RANGE;
  if (current === null) return direction > 0 ? feet(min) : null;
  const next = Math.round(current / LDG_ELEV_STEP) * LDG_ELEV_STEP + direction * LDG_ELEV_STEP;
  if (next < min) return null;
  return feet(Math.min(max, next));
}

export const formatLandingElevation = (elevation: number | null): string =>
  elevation === null ? 'AUTO' : `${String(Math.round(elevation))} ft`;

export const MAN_VS_KEYS: readonly {
  readonly direction: ManVsDirection;
  readonly label: string;
}[] = [
  { direction: 'up', label: 'UP' },
  { direction: 'dn', label: 'DN' },
];

export const MODE_SEL_OPTIONS: readonly SwitchOption<'auto' | 'man'>[] = [
  { value: 'auto', label: 'AUTO' },
  { value: 'man', label: 'MAN' },
];
