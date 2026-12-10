import { describe, expect, it } from 'vitest';
import {
  detentAngles,
  nearestDetent,
  pointerAngle,
  polar,
  stepDetent,
  topBandFree,
} from './rotary-geometry';

describe('rotary geometry', () => {
  it('spreads detents over the sweep', () => {
    expect(detentAngles(3)).toEqual([-60, 0, 60]);
    expect(detentAngles(1)).toEqual([0]);
  });

  it('measures angles clockwise from 12 o’clock and snaps to the nearest detent', () => {
    expect(pointerAngle(0, -1)).toBeCloseTo(0);
    expect(pointerAngle(1, 0)).toBeCloseTo(90);
    expect(pointerAngle(-1, 0)).toBeCloseTo(-90);
    const angles = detentAngles(3);
    expect(nearestDetent(angles, -80)).toBe(0);
    expect(nearestDetent(angles, 20)).toBe(1);
    expect(nearestDetent(angles, 45)).toBe(2);
  });

  it('steps clockwise and wraps, skipping a protected OFF', () => {
    expect(stepDetent(0, 3, true)).toBe(1);
    expect(stepDetent(1, 3, true)).toBe(2);
    expect(stepDetent(2, 3, true)).toBe(1);
    expect(stepDetent(null, 3, true)).toBe(1);
    expect(stepDetent(2, 3, false)).toBe(0);
    expect(stepDetent(1, 2, true)).toBe(0);
  });

  it('places points on a circle', () => {
    const top = polar(100, 100, 10, 0);
    expect(top.x).toBeCloseTo(100);
    expect(top.y).toBeCloseTo(90);
  });
});

describe('topBandFree', () => {
  it('is free when only the ends are printed (COLD … HOT)', () => {
    const angles = detentAngles(5, 240);
    expect(topBandFree(angles, ['COLD', '', '', '', 'HOT'])).toBe(true);
  });

  it('is taken by a legend printed at the top (NORM, AUTO)', () => {
    expect(topBandFree(detentAngles(3, 120), ['LO', 'NORM', 'HI'])).toBe(false);
  });
});
