import {
  celsius,
  type AirCondZone,
  type Celsius,
  type PackFlow,
  type XBleed,
} from '@remote-cockpit/domain';
import type { SwitchOption } from '@remote-cockpit/ui';

export const PACK_FLOW_OPTIONS: readonly SwitchOption<PackFlow>[] = [
  { value: 'lo', label: 'LO' },
  { value: 'norm', label: 'NORM' },
  { value: 'hi', label: 'HI' },
];

export const X_BLEED_OPTIONS: readonly SwitchOption<XBleed>[] = [
  { value: 'shut', label: 'SHUT' },
  { value: 'auto', label: 'AUTO' },
  { value: 'open', label: 'OPEN' },
];

/** Left to right as on the panel. */
export const AIR_COND_ZONES: readonly { id: AirCondZone; label: string; name: string }[] = [
  { id: 'cockpit', label: 'COCKPIT', name: 'Cockpit temperature' },
  { id: 'fwdCabin', label: 'FWD CABIN', name: 'Forward cabin temperature' },
  { id: 'aftCabin', label: 'AFT CABIN', name: 'Aft cabin temperature' },
];

/** COLD 18 °C to HOT 30 °C, turned half a degree at a time. */
const MIN = 18;
const MAX = 30;
const STEP = 0.5;

/** The next selected temperature one step colder (-1) or hotter (+1), or `null` at the stop. */
export function zoneTempAfter(current: number, direction: 1 | -1): Celsius | null {
  const next = Math.round((current + direction * STEP) / STEP) * STEP;
  return next < MIN || next > MAX ? null : celsius(next);
}

export const formatZoneTemp = (temperature: number): string => `${temperature.toFixed(1)} °C`;
