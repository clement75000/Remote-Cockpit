import type { LegendTone, PushbuttonLights } from '@remote-cockpit/ui';

/** One legend of a pushbutton and the read-back that lights it. */
export interface LegendSpec {
  readonly text: string;
  readonly tone: LegendTone;
  /** Lit when the system is on (`ON`, `AVAIL`) or when it is off (`OFF`). */
  readonly litWhen: 'on' | 'off';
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
  upper: { text: 'FAULT', tone: 'fault', litWhen: 'on' },
  lower: { text: 'OFF', tone: 'off', litWhen: 'off' },
  onDescription: 'auto',
};

/** Lens state for `spec` from the read-back. A FAULT legend lights only on a reported fault. */
export function pushbuttonLights(
  spec: PushbuttonSpec,
  on: boolean,
  fault = false,
): PushbuttonLights {
  const light = (legend: LegendSpec | undefined) => {
    if (!legend) return undefined;
    const lit = legend.tone === 'fault' ? fault : (legend.litWhen === 'on') === on;
    return { text: legend.text, tone: legend.tone, lit };
  };
  const upper = light(spec.upper);
  const lower = light(spec.lower);
  return { ...(upper ? { upper } : {}), ...(lower ? { lower } : {}) };
}
