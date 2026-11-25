import { describe, expect, it } from 'vitest';
import { LDG_ELEV_OPTIONS, MAN_VS_OPTIONS, ldgElevDetent } from './atc';

describe('CABIN PRESS knobs', () => {
  it('starts the LDG ELEV knob on AUTO, then -2 to 14 thousand ft every 500 ft', () => {
    expect(LDG_ELEV_OPTIONS[0]).toEqual({ value: 'auto', label: 'AUTO' });
    // -2 is a bare tick: its legend overprinted AUTO, one detent away.
    expect(LDG_ELEV_OPTIONS[1]).toEqual({ value: '-2000', label: '' });
    expect(LDG_ELEV_OPTIONS[2]).toEqual({ value: '-1500', label: '' });
    expect(LDG_ELEV_OPTIONS.at(-1)).toEqual({ value: '14000', label: '14' });
    expect(LDG_ELEV_OPTIONS).toHaveLength(34);
  });

  it('shows the read-back on the nearest detent', () => {
    expect(ldgElevDetent(null)).toBe('auto');
    expect(ldgElevDetent(1650)).toBe('1500');
    expect(ldgElevDetent(20000)).toBe('14000');
  });

  it('puts MAN V/S CTL UP on top and DN at the bottom', () => {
    expect(MAN_VS_OPTIONS.map((o) => o.value)).toEqual(['dn', 'neutral', 'up']);
  });
});
