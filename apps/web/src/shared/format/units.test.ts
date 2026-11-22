import { describe, expect, it } from 'vitest';
import { usePreferencesStore } from '../state/preferences-store';
import {
  formatLength,
  formatLengthValue,
  formatMass,
  formatMassValue,
  ftToM,
  lengthFromM,
  lengthToM,
  massFromKg,
  massToKg,
} from './units';

describe('display units', () => {
  it('converts and formats masses', () => {
    expect(massFromKg(1000, 'kg')).toBe(1000);
    expect(massFromKg(1000, 'lb')).toBe(2205);
    expect(massToKg(2205, 'lb')).toBeCloseTo(1000.17, 2);
    expect(massToKg(5, 'kg')).toBe(5);
    expect(formatMass(64_300, 'kg')).toBe('64 300 kg');
    expect(formatMass(64_300, 'lb')).toBe('141 757 lb');
    expect(formatMass(null, 'lb')).toBe('—');
    expect(formatMassValue(-1200, 'kg')).toBe('−1 200');
  });

  it('converts and formats lengths', () => {
    expect(lengthFromM(3000, 'ft')).toBe(9843);
    expect(lengthFromM(3000, 'm')).toBe(3000);
    expect(lengthToM(1000, 'ft')).toBeCloseTo(304.8);
    expect(lengthToM(10, 'm')).toBe(10);
    expect(ftToM(1000)).toBeCloseTo(304.8);
    expect(formatLength(2400, 'm')).toBe('2 400 m');
    expect(formatLength(2400, 'ft')).toBe('7 874 ft');
    expect(formatLength(null, 'm')).toBe('—');
    expect(formatLengthValue(2400, 'ft')).toBe('7 874');
  });

  it('keeps only valid stored units', async () => {
    usePreferencesStore.setState({ massUnit: 'kg', lengthUnit: 'm' });
    localStorage.setItem(
      'rc.preferences',
      JSON.stringify({ state: { massUnit: 'lb', lengthUnit: 'yards' }, version: 2 }),
    );
    await usePreferencesStore.persist.rehydrate();
    expect(usePreferencesStore.getState().massUnit).toBe('lb');
    expect(usePreferencesStore.getState().lengthUnit).toBe('m');
    localStorage.removeItem('rc.preferences');
  });
});
