import { describe, expect, it } from 'vitest';
import { distanceBetween, geoPoint, type GeoPoint } from '@remote-cockpit/domain';
import { layerGroupOf } from '../models/map-layers';
import { RANGE_RING_COUNT, rangeRingFeatures, rangeRingStepNm } from '../models/range-ring-layers';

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
    const { features } = rangeRingFeatures(lfpg, 5, 0);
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
    const names = rangeRingFeatures(lfpg, 0.25, 90)
      .features.filter((f) => f.properties.kind === 'label')
      .map((f) => f.properties.name);
    expect(names).toEqual(['0.25', '0.5', '0.75', '1 NM']);
    expect(rangeRingFeatures(null, 5, 0).features).toHaveLength(0);
  });

  it('belongs to its own layer group', () => {
    expect(layerGroupOf('range-ring-line')).toBe('rangeRings');
    expect(layerGroupOf('range-ring-label')).toBe('rangeRings');
  });
});
