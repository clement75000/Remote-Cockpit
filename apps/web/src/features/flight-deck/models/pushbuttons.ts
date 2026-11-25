import type { LegendTone, PushbuttonLights } from '@remote-cockpit/ui';

/** One legend of a pushbutton: what is printed on the lens and its colour when lit. */
export interface LegendSpec {
  readonly text: string;
  readonly tone: LegendTone;
}

/** Which halves the aircraft lights (from the API, never derived from the switch here). */
export interface LensState {
  readonly upper: boolean;
  readonly lower: boolean;
}

/** How an A320 overhead pushbutton shows its state (FCOM DSC-31: "lights-out" philosophy). */
export interface PushbuttonSpec {
  readonly upper?: LegendSpec;
  readonly lower?: LegendSpec;
  /** Spoken read-back when on, e.g. "auto". */
  readonly onDescription: string;
}

/** BAT 1/2: blank in AUTO, white OFF when released, amber FAULT. */
export const BATTERY_PB: PushbuttonSpec = {
  upper: { text: 'FAULT', tone: 'amber' },
  lower: { text: 'OFF', tone: 'white' },
  onDescription: 'auto',
};

/** The lens of `spec` lit as the aircraft lights it. */
export function pushbuttonLights(spec: PushbuttonSpec, lit: LensState): PushbuttonLights {
  const light = (legend: LegendSpec | undefined, on: boolean) =>
    legend ? { text: legend.text, tone: legend.tone, lit: on } : undefined;
  const upper = light(spec.upper, lit.upper);
  const lower = light(spec.lower, lit.lower);
  return { ...(upper ? { upper } : {}), ...(lower ? { lower } : {}) };
}

/** Fuel pumps and centre-tank transfer valves: blank when on, white OFF, amber FAULT. */
export const FUEL_PUMP_PB: PushbuttonSpec = {
  upper: { text: 'FAULT', tone: 'amber' },
  lower: { text: 'OFF', tone: 'white' },
  onDescription: 'on',
};

/** X FEED: white ON when selected, green OPEN when the valve is open. */
export const X_FEED_PB: PushbuttonSpec = {
  upper: { text: 'OPEN', tone: 'green' },
  lower: { text: 'ON', tone: 'white' },
  onDescription: 'on',
};

/** EXT PWR: green AVAIL when a ground unit is connected, blue ON once selected. */
export const EXT_PWR_PB: PushbuttonSpec = {
  upper: { text: 'AVAIL', tone: 'green' },
  lower: { text: 'ON', tone: 'blue' },
  onDescription: 'on',
};

/** PACK 1/2: blank when on, white OFF, amber FAULT. */
export const PACK_PB: PushbuttonSpec = {
  upper: { text: 'FAULT', tone: 'amber' },
  lower: { text: 'OFF', tone: 'white' },
  onDescription: 'on',
};

/** WING, ENG 1/2 anti-ice: blue ON, amber FAULT. */
export const ANTI_ICE_PB: PushbuttonSpec = {
  upper: { text: 'FAULT', tone: 'amber' },
  lower: { text: 'ON', tone: 'blue' },
  onDescription: 'on',
};

/** PROBE/WINDOW HEAT: blue ON when forced on; blank in AUTO. */
export const PROBE_HEAT_PB: PushbuttonSpec = {
  lower: { text: 'ON', tone: 'blue' },
  onDescription: 'on',
};

/** OXYGEN CREW SUPPLY: blank when supplying, white OFF. */
export const CREW_SUPPLY_PB: PushbuttonSpec = {
  upper: { text: 'FAULT', tone: 'amber' },
  lower: { text: 'OFF', tone: 'white' },
  onDescription: 'on',
};

/** CABIN PRESS MODE SEL: blank in AUTO, white MAN, amber FAULT. */
export const MODE_SEL_PB: PushbuttonSpec = {
  upper: { text: 'FAULT', tone: 'amber' },
  lower: { text: 'MAN', tone: 'white' },
  onDescription: 'auto',
};

/** DITCHING (guarded): blue ON. */
export const DITCHING_PB: PushbuttonSpec = {
  lower: { text: 'ON', tone: 'blue' },
  onDescription: 'on',
};

/**
 * Pedestal ENG panel light under each master: red FIRE (engine fire, from the aircraft) over an
 * amber FAULT (start fault: not sent by the API yet, so it stays dark). A light, not a switch.
 */
export const ENG_FIRE_FAULT_LIGHT: PushbuttonSpec = {
  upper: { text: 'FIRE', tone: 'red' },
  lower: { text: 'FAULT', tone: 'amber' },
  onDescription: 'fire',
};
