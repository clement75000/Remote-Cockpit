import { describe, expect, it } from 'vitest';
import { ZONE_TEMP_OPTIONS, formatZoneTemp, zoneTempAfter, zoneTempDetent } from './aircond';

describe('zone temperature knobs', () => {
  it('turns half a degree at a time between COLD 18 and HOT 30 °C', () => {
    expect(zoneTempAfter(24, 1)).toBe(24.5);
    expect(zoneTempAfter(24.2, -1)).toBe(23.5);
    expect(zoneTempAfter(30, 1)).toBeNull();
    expect(zoneTempAfter(18, -1)).toBeNull();
    expect(formatZoneTemp(24)).toBe('24.0 °C');
  });

  it('gives the knob a detent every half degree, COLD and HOT printed at the ends', () => {
    expect(ZONE_TEMP_OPTIONS).toHaveLength(25);
    expect(ZONE_TEMP_OPTIONS[0]).toEqual({ value: '18.0', label: 'COLD' });
    expect(ZONE_TEMP_OPTIONS[24]).toEqual({ value: '30.0', label: 'HOT' });
    expect(ZONE_TEMP_OPTIONS[12]).toEqual({ value: '24.0', label: '' });
    // The read-back moves in 0.2 °C steps: the pointer shows the nearest detent.
    expect(zoneTempDetent(24.2)).toBe('24.0');
    expect(zoneTempDetent(24.4)).toBe('24.5');
    expect(zoneTempDetent(31)).toBe('30.0');
  });
});
