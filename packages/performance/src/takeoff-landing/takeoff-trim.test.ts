import { describe, expect, it } from 'vitest';
import { percentMac } from '@remote-cockpit/domain';
import { A320NEO_PERFORMANCE as A320 } from './a320neo';
import { takeoffTrim, takeoffTrimFor } from './takeoff-trim';

describe('takeoff trim', () => {
  it('reads the A32NX trim line: UP 3.8 at 17 % MAC, DN 2.5 at 40 % MAC', () => {
    expect(takeoffTrim(A320, percentMac(17))).toBe(3.8);
    expect(takeoffTrim(A320, percentMac(40))).toBe(-2.5);
    expect(takeoffTrim(A320, percentMac(20))).toBe(3);
    expect(takeoffTrim(A320, percentMac(32))).toBe(-0.3);
  });

  it('rounds to a tenth of a degree, never to −0', () => {
    expect(takeoffTrim(A320, percentMac(25))).toBe(1.6);
    expect(takeoffTrim(A320, percentMac(30))).toBe(0.2);
    // −0.03 rounds to 0, shown UP0.0 like the aircraft's own.
    expect(Object.is(takeoffTrim(A320, percentMac(31)), 0)).toBe(true);
  });

  it('holds the end values outside the chart', () => {
    expect(takeoffTrim(A320, percentMac(10))).toBe(3.8);
    expect(takeoffTrim(A320, percentMac(45))).toBe(-2.5);
  });

  it('has no trim for an aircraft without performance data', () => {
    expect(takeoffTrimFor('FBW_A32NX', percentMac(17))).toBe(3.8);
    expect(takeoffTrimFor('PMDG_737', percentMac(17))).toBeNull();
  });
});
