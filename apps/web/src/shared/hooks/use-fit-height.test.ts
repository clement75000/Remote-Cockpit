import { describe, expect, it } from 'vitest';
import { MIN_FIT_SCALE, nextFitScale } from './use-fit-height';

describe('nextFitScale', () => {
  it('keeps full size when the page fits', () => {
    expect(nextFitScale(1, 500, -40)).toBe(1);
  });
  it('shrinks the page by the share that overflows', () => {
    expect(nextFitScale(1, 748, 206)).toBe(0.72);
  });
  it('grows back when room appears', () => {
    expect(nextFitScale(0.72, 500, -100)).toBe(0.86);
  });
  it('tries the minimum once, then gives up and scrolls', () => {
    expect(nextFitScale(1, 1252, 860)).toBe(MIN_FIT_SCALE);
    expect(nextFitScale(MIN_FIT_SCALE, 900, 500)).toBe(1);
  });
});
