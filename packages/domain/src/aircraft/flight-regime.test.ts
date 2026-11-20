import { describe, expect, it } from 'vitest';
import { feetPerMinute, knots } from '../units';
import { classifyFlightRegime } from './flight-regime';

const sample = (onGround: boolean, gs: number, vs: number) => ({
  onGround,
  groundSpeed: knots(gs),
  verticalSpeed: feetPerMinute(vs),
});

describe('classifyFlightRegime', () => {
  it.each([
    [sample(true, 0, 0), 'parked'],
    [sample(true, 0.9, 0), 'parked'],
    [sample(true, 1, 0), 'taxi'],
    [sample(true, 39.9, 0), 'taxi'],
    [sample(true, 40, 0), 'groundRoll'],
    [sample(true, 140, 0), 'groundRoll'],
    [sample(false, 250, 2500), 'climb'],
    [sample(false, 450, 501), 'climb'],
    [sample(false, 450, 500), 'level'],
    [sample(false, 450, -500), 'level'],
    [sample(false, 300, -1800), 'descent'],
  ] as const)('classifies %o as %s', (position, regime) => {
    expect(classifyFlightRegime(position)).toBe(regime);
  });
});
