import { describe, expect, it } from 'vitest';
import { formatZoneTemp, zoneTempAfter } from './aircond';

describe('zone temperature knobs', () => {
  it('turns half a degree at a time between COLD 18 and HOT 30 °C', () => {
    expect(zoneTempAfter(24, 1)).toBe(24.5);
    expect(zoneTempAfter(24.2, -1)).toBe(23.5);
    expect(zoneTempAfter(30, 1)).toBeNull();
    expect(zoneTempAfter(18, -1)).toBeNull();
    expect(formatZoneTemp(24)).toBe('24.0 °C');
  });
});
