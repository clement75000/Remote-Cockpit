import { describe, expect, it } from 'vitest';
import { timestamp } from '../units';
import { hasAllCapabilities, hasCapability, isStale, type AircraftCapabilities } from './index';

const a32nx: AircraftCapabilities = {
  aircraftType: 'FBW_A32NX',
  capabilities: new Set(['fcu', 'lighting', 'mcdu']),
};

describe('capabilities', () => {
  it('reports single and combined capabilities', () => {
    expect(hasCapability(a32nx, 'fcu')).toBe(true);
    expect(hasCapability(a32nx, 'boarding')).toBe(false);
    expect(hasAllCapabilities(a32nx, ['fcu', 'mcdu'])).toBe(true);
    expect(hasAllCapabilities(a32nx, ['fcu', 'pushback'])).toBe(false);
  });
});

describe('isStale', () => {
  it('marks samples older than 2 s as stale', () => {
    const sample = { sampledAt: timestamp(10_000) };
    expect(isStale(sample, timestamp(12_000))).toBe(false);
    expect(isStale(sample, timestamp(12_001))).toBe(true);
  });
});
