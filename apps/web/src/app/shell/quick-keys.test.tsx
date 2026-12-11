import { describe, expect, it } from 'vitest';
import { PHASE_PROFILES } from '../../features/phase/models/phase-profile';
import { quickKeys } from './QuickKeys';

describe('status strip quick keys', () => {
  it('opens the glareshield and the maps before the phase is known', () => {
    expect(quickKeys(null).map((key) => key.label)).toEqual(['FCU', 'MAP', 'EFIS', 'TAXI']);
  });

  it('follows the phase: the pedestal, FCU, lights and EFIS at takeoff', () => {
    expect(quickKeys(PHASE_PROFILES.takeoff)).toEqual([
      { label: 'F/CTL', to: '/aircraft/controls', name: 'Flight controls', icon: 'flightControls' },
      { label: 'FCU', to: '/flight/fcu', name: 'Flight control unit', icon: 'fcu' },
      { label: 'LIGHTS', to: '/overhead/press-lt', name: 'Overhead lights', icon: 'lighting' },
      { label: 'EFIS', to: '/flight/efis', name: 'EFIS control panel', icon: 'efis' },
    ]);
  });
});
