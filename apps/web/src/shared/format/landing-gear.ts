import { gearStatus, type GearStatus, type LandingGearState } from '@remote-cockpit/domain';
import { assertNever } from '@remote-cockpit/shared';

export interface GearIndication {
  /** DOWN (all three down and locked), UP (all up and locked), or UNLK (anything else). */
  readonly value: 'DOWN' | 'UP' | 'UNLK';
  /** Green when down and locked, amber while unlocked, neutral when up. */
  readonly severity: 'normal' | 'caution' | 'neutral';
  readonly accessibleLabel: string;
}

const INDICATIONS: Readonly<Record<GearStatus, GearIndication>> = {
  down: { value: 'DOWN', severity: 'normal', accessibleLabel: 'Landing gear down and locked' },
  up: { value: 'UP', severity: 'neutral', accessibleLabel: 'Landing gear up and locked' },
  transit: { value: 'UNLK', severity: 'caution', accessibleLabel: 'Landing gear unlocked' },
};

/** The whole landing gear in one word, as the bottom bar and the dashboard show it. */
export function gearIndication(gear: Pick<LandingGearState, 'legs'>): GearIndication {
  const status = gearStatus(gear);
  switch (status) {
    case 'down':
    case 'up':
    case 'transit':
      return INDICATIONS[status];
    default:
      return assertNever(status);
  }
}
