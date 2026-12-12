import { describe, expect, it } from 'vitest';
import { flapsThs, formatThs } from '../models/flaps-ths';

describe('FLAPS/THS (MCDU PERF TAKE OFF)', () => {
  it('writes the THS as the MCDU does', () => {
    expect(formatThs(1.6)).toBe('UP1.6');
    expect(formatThs(-0.3)).toBe('DN0.3');
    expect(formatThs(0)).toBe('UP0.0');
  });

  it('enters 1+F as flaps 1, with the THS of the takeoff CG and where the CG came from', () => {
    expect(flapsThs('1+F', { cg: 25, source: 'aircraft CG' }, 'FBW_A32NX')).toEqual({
      value: '1/UP1.6',
      note: 'THS for CG 25.0 % MAC (aircraft CG)',
      commands: [
        { type: 'flaps.set', position: '1' },
        { type: 'trim.pitch', angle: 1.6 },
      ],
    });
    expect(flapsThs('3', { cg: 32, source: 'W&B loadsheet TOCG' }, 'FBW_A32NX').value).toBe(
      '3/DN0.3',
    );
  });

  it('leaves the THS blank rather than guessing', () => {
    expect(flapsThs('2', null, 'FBW_A32NX')).toEqual({
      value: '2/---',
      note: 'THS needs the takeoff CG: prepare a loadsheet in W&B, or load the aircraft.',
      commands: [],
    });
    expect(flapsThs('2', { cg: 25, source: 'aircraft CG' }, 'PMDG_737')).toEqual({
      value: '2/---',
      note: 'No takeoff trim data for this aircraft.',
      commands: [],
    });
  });
});
