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

/** LDG ELEV knob: AUTO at the left stop, then -2 000 to 14 000 ft in 500 ft detents. */
export const LDG_ELEV_DETENT = 500;
export const LDG_ELEV_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'auto', label: 'AUTO' },
  ...Array.from(
    {
      length: (LANDING_ELEVATION_RANGE.max - LANDING_ELEVATION_RANGE.min) / LDG_ELEV_DETENT + 1,
    },
    (_, i) => {
      const feetValue = LANDING_ELEVATION_RANGE.min + i * LDG_ELEV_DETENT;
      // Printed in thousands every 2 000 ft, as on the panel. The first detent (-2) stays a bare
      // tick: it sits one detent (~8°) from AUTO, and the two legends overprinted each other.
      const printed = feetValue % 2000 === 0 && feetValue !== LANDING_ELEVATION_RANGE.min;
      const label = printed ? String(feetValue / 1000) : '';
      return { value: String(feetValue), label };
    },
  ),
];

/** The detent showing a read-back landing elevation (`null` = AUTO). */
export function ldgElevDetent(elevation: number | null): string {
  if (elevation === null) return 'auto';
  const { min, max } = LANDING_ELEVATION_RANGE;
  const snapped = Math.round(elevation / LDG_ELEV_DETENT) * LDG_ELEV_DETENT;
  return String(Math.min(max, Math.max(min, snapped)));
}

/** MAN V/S CTL toggle: DN at the bottom, neutral, UP on top (spring-loaded to neutral). */
export const MAN_VS_OPTIONS: readonly { value: 'dn' | 'neutral' | 'up'; label: string }[] = [
  { value: 'dn', label: 'DN' },
  { value: 'neutral', label: '' },
  { value: 'up', label: 'UP' },
];
