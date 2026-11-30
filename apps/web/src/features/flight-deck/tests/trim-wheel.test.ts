import { describe, expect, it } from 'vitest';
import {
  TRIM_UNITS_PER_DEGREE,
  clampTrim,
  trimAfterDrag,
  trimScaleMarks,
  wheelStripes,
} from '../models/trim-wheel';

describe('pitch trim wheel', () => {
  it('trims nose up when pulled back (dragged down), within the travel, to a tenth', () => {
    expect(trimAfterDrag(0, TRIM_UNITS_PER_DEGREE * 1.23)).toBe(1.2);
    expect(trimAfterDrag(1, -TRIM_UNITS_PER_DEGREE * 2)).toBe(-1);
    expect(trimAfterDrag(0, -TRIM_UNITS_PER_DEGREE * 50)).toBe(-4);
    expect(clampTrim(20)).toBe(13.5);
  });

  it('shows only the stripes facing the pilot, the rim turning with the trim', () => {
    const level = wheelStripes(0, 100);
    expect(level.every(({ facing }) => facing > 0 && facing <= 1)).toBe(true);
    expect(level.every(({ offset }) => Math.abs(offset) <= 100)).toBe(true);
    // A stripe face-on at the centre at 0; one degree of trim moves it down by one degree of scale.
    const centre = level.find(({ offset }) => Math.abs(offset) < 1e-9);
    expect(centre?.facing).toBe(1);
    const turned = wheelStripes(0.5, 100).find(({ facing }) => facing > 0.95);
    expect(turned?.offset).toBeCloseTo(100 * Math.sin((0.5 * TRIM_UNITS_PER_DEGREE) / 100));
  });

  it('runs the scale under the index: nose-up values above, half-degree ticks, UP and DN', () => {
    const marks = trimScaleMarks(1.2, 60);
    expect(marks.map(({ degrees }) => degrees)).toEqual([0, 0.5, 1, 1.5, 2, 2.5]);
    const one = marks.find(({ degrees }) => degrees === 1);
    expect(one).toMatchObject({ major: true, sense: 'UP' });
    expect(one?.offset).toBeCloseTo(0.2 * TRIM_UNITS_PER_DEGREE);
    expect(marks.find(({ degrees }) => degrees === 0)?.sense).toBeNull();
    expect(marks.find(({ degrees }) => degrees === 0.5)?.major).toBe(false);
    expect(trimScaleMarks(-3.8, 60).at(0)?.degrees).toBe(-4);
    expect(trimScaleMarks(-3.8, 60).at(0)?.sense).toBe('DN');
  });
});
