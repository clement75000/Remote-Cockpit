import type { MasterLight } from '@remote-cockpit/domain';
import type { LegendTone, PushbuttonLights } from '@remote-cockpit/ui';

/** A glareshield attention getter: MASTER WARN (red) or MASTER CAUT (amber). */
export interface MasterLightKey {
  readonly id: MasterLight;
  /** Lower line of the lens: WARN or CAUT, under MASTER. */
  readonly legend: string;
  readonly tone: LegendTone;
  /** Spoken name. */
  readonly name: string;
}

/** Left to right as on the glareshield: MASTER WARN, then MASTER CAUT. */
export const MASTER_LIGHT_KEYS: readonly MasterLightKey[] = [
  { id: 'warning', legend: 'WARN', tone: 'red', name: 'Master warning' },
  { id: 'caution', legend: 'CAUT', tone: 'amber', name: 'Master caution' },
];

/** The command target of each attention getter (status line, lifecycle). */
export const masterTarget = (id: MasterLight): string => `master.${id}`;

/** The lens of a key: MASTER over WARN or CAUT, both lit together as the aircraft lights them. */
export function masterLens(key: MasterLightKey, lit: boolean): PushbuttonLights {
  return {
    upper: { text: 'MASTER', tone: key.tone, lit },
    lower: { text: key.legend, tone: key.tone, lit },
  };
}
