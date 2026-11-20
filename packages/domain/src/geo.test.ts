import { describe, expect, it } from 'vitest';
import { destinationPoint, distanceBetween, geoPoint, initialBearing, type GeoPoint } from './geo';
import { meters } from './units';

const point = (lat: number, lon: number): GeoPoint => {
  const result = geoPoint(lat, lon);
  if (!result.ok) throw new Error('invalid test point');
  return result.value;
};

describe('geoPoint', () => {
  it('rejects out-of-range coordinates', () => {
    expect(geoPoint(91, 0)).toEqual({ ok: false, error: { kind: 'invalidLatitude', value: 91 } });
    expect(geoPoint(0, -181)).toEqual({
      ok: false,
      error: { kind: 'invalidLongitude', value: -181 },
    });
    expect(geoPoint(Number.NaN, 0).ok).toBe(false);
  });
});

describe('distanceBetween', () => {
  it('measures one degree of latitude as ~60 NM', () => {
    expect(distanceBetween(point(0, 0), point(1, 0)) / 1852).toBeCloseTo(60.04, 1);
  });

  it('matches a known airport pair (EGLL to LFPG ~ 348 km)', () => {
    const egll = point(51.4706, -0.461941);
    const lfpg = point(49.009722, 2.547778);
    expect(Math.round(distanceBetween(egll, lfpg) / 1000)).toBeGreaterThanOrEqual(345);
    expect(Math.round(distanceBetween(egll, lfpg) / 1000)).toBeLessThanOrEqual(350);
  });

  it('is zero for identical points', () => {
    expect(distanceBetween(point(10, 10), point(10, 10))).toBe(0);
  });
});

describe('initialBearing', () => {
  it('returns cardinal bearings', () => {
    expect(initialBearing(point(0, 0), point(1, 0))).toBeCloseTo(0, 6);
    expect(initialBearing(point(0, 0), point(0, 1))).toBeCloseTo(90, 6);
    expect(initialBearing(point(1, 0), point(0, 0))).toBeCloseTo(180, 6);
    expect(initialBearing(point(0, 1), point(0, 0))).toBeCloseTo(270, 6);
  });
});

describe('destinationPoint', () => {
  it('is the inverse of distance and bearing', () => {
    const egll = point(51.4706, -0.461941);
    const lfpg = point(49.009722, 2.547778);
    const reached = destinationPoint(egll, initialBearing(egll, lfpg), distanceBetween(egll, lfpg));
    expect(reached.lat).toBeCloseTo(lfpg.lat, 6);
    expect(reached.lon).toBeCloseTo(lfpg.lon, 6);
  });

  it('moves one nautical mile north as 1/60 degree of latitude', () => {
    const reached = destinationPoint(point(0, 0), 0, meters(1852));
    expect(reached.lat).toBeCloseTo(1 / 60, 3);
    expect(reached.lon).toBeCloseTo(0, 9);
  });

  it('wraps longitude across the antimeridian', () => {
    const reached = destinationPoint(point(0, 179.99), 90, meters(5_000));
    expect(reached.lon).toBeLessThan(-179.9);
  });
});
