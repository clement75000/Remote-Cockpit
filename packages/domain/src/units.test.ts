import { describe, expect, it } from 'vitest';
import {
  celsius,
  degreesMagnetic,
  degreesTrue,
  feet,
  feetPerMinute,
  feetToMeters,
  hectopascals,
  kilograms,
  knots,
  metersToFeet,
  metersToNauticalMiles,
  nauticalMiles,
  nauticalMilesToMeters,
  timestamp,
  trueToMagnetic,
} from './units';

describe('units', () => {
  it('converts feet and metres both ways', () => {
    expect(feetToMeters(feet(1000))).toBeCloseTo(304.8, 6);
    expect(metersToFeet(feetToMeters(feet(35_000)))).toBeCloseTo(35_000, 6);
  });

  it('converts nautical miles and metres', () => {
    expect(nauticalMilesToMeters(nauticalMiles(1))).toBe(1852);
    expect(metersToNauticalMiles(nauticalMilesToMeters(nauticalMiles(12.5)))).toBeCloseTo(12.5, 9);
  });

  it('normalises headings into [0, 360)', () => {
    expect(degreesTrue(360)).toBe(0);
    expect(degreesTrue(-10)).toBe(350);
    expect(degreesTrue(725)).toBe(5);
    expect(Object.is(degreesTrue(-360), 0)).toBe(true);
    expect(degreesMagnetic(-90)).toBe(270);
  });

  it('applies easterly variation when converting true to magnetic', () => {
    expect(trueToMagnetic(degreesTrue(5), 10)).toBe(355);
    expect(trueToMagnetic(degreesTrue(90), -3)).toBe(93);
  });

  it('passes finite values through unchanged', () => {
    expect([knots(250), feetPerMinute(-1800), kilograms(62_500)]).toEqual([250, -1800, 62_500]);
    expect([hectopascals(1013), celsius(-56.5), timestamp(1)]).toEqual([1013, -56.5, 1]);
  });

  it('rejects non-finite values', () => {
    expect(() => feet(Number.NaN)).toThrow(RangeError);
    expect(() => degreesTrue(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
