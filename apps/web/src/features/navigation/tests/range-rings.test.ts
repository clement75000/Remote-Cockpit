import { describe, expect, it } from 'vitest';
import { distanceBetween, geoPoint, nauticalMiles, type GeoPoint } from '@remote-cockpit/domain';
import { layerGroupOf } from '../models/map-layers';
import {
  RANGE_RING_COUNT,
  rangeRingFeatures,
  rangeRingKey,
  rangeRingLabelBearing,
  rangeRingStepNm,
} from '../models/range-ring-layers';

const point = (lat: number, lon: number): GeoPoint => {
  const result = geoPoint(lat, lon);
  if (!result.ok) throw new Error('invalid test point');
  return result.value;
};
const lfpg = point(49.009722, 2.547778);

describe('range rings', () => {
  it('picks a step so the rings fit the view, larger when zoomed out', () => {
    const terminal = rangeRingStepNm(11, 49, 800);
    const enRoute = rangeRingStepNm(7, 49, 800);
    expect(terminal).toBe(1);
    expect(enRoute).toBeGreaterThan(terminal);
    expect(rangeRingStepNm(18, 49, 800)).toBe(0.1);
    expect(rangeRingStepNm(1, 49, 800)).toBe(160);
  });

  it('draws evenly spaced closed rings around the aircraft, labelled in NM', () => {
    const { features } = rangeRingFeatures(lfpg, nauticalMiles(5), 0);
    const rings = features.filter((f) => f.properties.kind === 'ring');
    const labels = features.filter((f) => f.properties.kind === 'label');
    expect(rings).toHaveLength(RANGE_RING_COUNT);
    expect(labels.map((l) => l.properties.name)).toEqual(['5', '10', '15', '20 NM']);
    const first = rings[0];
    if (first?.geometry.type !== 'LineString') throw new Error('ring is a line');
    const [start] = first.geometry.coordinates;
    expect(first.geometry.coordinates.at(-1)).toEqual(start);
    if (!start) throw new Error('ring has points');
    const radius = distanceBetween(lfpg, point(start[1], start[0]));
    expect(radius / 1852).toBeCloseTo(5, 2);
  });

  it('formats fractional steps and draws nothing without a position', () => {
    const names = rangeRingFeatures(lfpg, nauticalMiles(0.25), 90)
      .features.filter((f) => f.properties.kind === 'label')
      .map((f) => f.properties.name);
    expect(names).toEqual(['0.25', '0.5', '0.75', '1 NM']);
    expect(rangeRingFeatures(null, nauticalMiles(5), 0).features).toHaveLength(0);
  });

  it('keeps rings that cross the antimeridian continuous', () => {
    const fiji = point(-17.75, 179.5);
    const rings = rangeRingFeatures(fiji, nauticalMiles(40), 0).features.filter(
      (f) => f.properties.kind === 'ring',
    );
    for (const ring of rings) {
      if (ring.geometry.type !== 'LineString') throw new Error('ring is a line');
      const lons = ring.geometry.coordinates.map(([lon]) => lon);
      const jumps = lons.slice(1).map((lon, i) => Math.abs(lon - (lons[i] ?? lon)));
      expect(Math.max(...jumps)).toBeLessThan(10);
    }
    const outer = rings.at(-1);
    if (outer?.geometry.type !== 'LineString') throw new Error('ring is a line');
    expect(Math.max(...outer.geometry.coordinates.map(([lon]) => lon))).toBeGreaterThan(180);
  });

  it('redraws only when the aircraft moves about a pixel, not every predicted frame', () => {
    const step = nauticalMiles(1);
    const key = (lat: number, lon: number, zoom = 14) =>
      rangeRingKey(point(lat, lon), step, 90, zoom);
    // 100 predicted frames ~0.1 m apart (3 s of slow taxi, 10 m): a few redraws, not 100.
    const frames = Array.from({ length: 100 }, (_, i) => key(49.0097 + i * 0.0000009, 2.5478));
    expect(new Set(frames).size).toBeLessThanOrEqual(5);
    // ~110 m apart, many pixels at zoom 14: new picture.
    expect(key(49.0097, 2.5478)).not.toBe(key(49.0107, 2.5478));
    // A pinch zoom within the same zoom level keeps the picture.
    expect(key(49.0097, 2.5478, 14.2)).toBe(key(49.0097, 2.5478, 14.7));
  });

  it('keeps the labels on screen left whatever the track, right when the track points left', () => {
    // North-up: a turn leaves the labels (and the cache key) where they are.
    for (const track of [0, 60, 135, 180, 320]) expect(rangeRingLabelBearing(0, track)).toBe(270);
    // Track vector pointing left: labels move to the right so they never sit under it.
    expect(rangeRingLabelBearing(0, 270)).toBe(90);
    expect(rangeRingLabelBearing(0, 240)).toBe(90);
    // Track-up: screen left is square to the left of the track.
    expect(rangeRingLabelBearing(60, 60)).toBe(330);
  });

  it('belongs to its own layer group', () => {
    expect(layerGroupOf('range-ring-line')).toBe('rangeRings');
    expect(layerGroupOf('range-ring-label')).toBe('rangeRings');
  });
});
