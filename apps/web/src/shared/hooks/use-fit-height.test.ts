import { describe, expect, it } from 'vitest';
import { MIN_FIT_SCALE, fitScale, regionOverflow } from './use-fit-height';

/** A page `height` px tall at full size, in a region `region` px tall. */
const linear = (height: number, region: number) => (scale: number) => height * scale - region;

describe('fitScale', () => {
  it('keeps full size when the page fits', () => {
    expect(fitScale(linear(500, 600), 600)).toBe(1);
  });
  it('takes the largest whole-percent zoom that fits', () => {
    expect(fitScale(linear(748, 542), 542)).toBe(0.72);
  });
  it('keeps the minimum when the page nearly fits there', () => {
    expect(fitScale(linear(720, 480), 480)).toBe(MIN_FIT_SCALE);
  });
  it('gives up and scrolls at full size when even the minimum is far off', () => {
    expect(fitScale(linear(1400, 500), 500)).toBe(1);
  });
  it('only returns a zoom measured to fit when layouts switch with the zoom', () => {
    // Below 0.8 the page switches to a shorter layout (container queries see a wider page).
    const overflowAt = (scale: number) => (scale < 0.8 ? 600 : 800) * scale - 500;
    const scale = fitScale(overflowAt, 500);
    expect(overflowAt(scale)).toBeLessThanOrEqual(0.5);
    expect(scale).toBeGreaterThanOrEqual(MIN_FIT_SCALE);
  });
});

describe('regionOverflow', () => {
  it('is the region overflow while the page is taller', () => {
    expect(regionOverflow(900, 600, 900)).toBe(300);
  });
  it('is the room left under a page that fits', () => {
    expect(regionOverflow(600, 600, 480)).toBe(-120);
  });
  it('is never positive for a page that fits', () => {
    expect(regionOverflow(600, 600, 600.4)).toBe(0);
  });
});
