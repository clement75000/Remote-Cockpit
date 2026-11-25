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

/**
 * Zone knob detents, COLD 18 °C to HOT 30 °C every half degree: only the ends carry a printed
 * legend, as on the panel; the others are graduations.
 */
export const ZONE_TEMP_OPTIONS: readonly SwitchOption<string>[] = Array.from(
  { length: Math.round((MAX - MIN) / STEP) + 1 },
  (_, i) => {
    const temperature = MIN + i * STEP;
    const label = temperature === MIN ? 'COLD' : temperature === MAX ? 'HOT' : '';
    return { value: temperature.toFixed(1), label };
  },
);

/** The detent showing a read-back temperature (the knob reads in 0.2 °C steps). */
export function zoneTempDetent(temperature: number): string {
  const snapped = Math.min(MAX, Math.max(MIN, Math.round(temperature / STEP) * STEP));
  return snapped.toFixed(1);
}
