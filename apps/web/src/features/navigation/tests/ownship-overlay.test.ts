import { describe, expect, it } from 'vitest';
import { geoPoint, type GeoPoint } from '@remote-cockpit/domain';
import { ALL_LAYERS_VISIBLE } from '../models/map-layers';
import type { Project } from '../models/map-redraw';
import { EMPTY_OVERLAY, overlayPicture, type OverlayInput } from '../models/ownship-overlay';
import { RANGE_RING_COUNT } from '../models/range-ring-layers';

const point = (lat: number, lon: number): GeoPoint => {
  const result = geoPoint(lat, lon);
  if (!result.ok) throw new Error('invalid test point');
  return result.value;
};

/** Equirectangular, 10 000 px per degree, origin at the aircraft. */
const at = point(49, 2.5);
const project: Project = (p) => ({ x: (p.lon - at.lon) * 10_000, y: (at.lat - p.lat) * 10_000 });

const input: OverlayInput = {
  aircraft: { position: at, vectorEnd: point(49, 2.6), heading: 90, track: 90 },
  mapBearing: 0,
  zoom: 12,
  viewportPx: 800,
  visibility: ALL_LAYERS_VISIBLE,
};

describe('own-ship overlay', () => {
  it('is empty without an aircraft', () => {
    expect(overlayPicture(project, { ...input, aircraft: null })).toBe(EMPTY_OVERLAY);
  });

  it('places the aircraft and its track vector on screen', () => {
    const picture = overlayPicture(project, input);
    expect(picture.aircraft?.rotationDeg).toBe(90);
    expect(picture.aircraft?.at.x).toBeCloseTo(0);
    expect(picture.aircraft?.at.y).toBeCloseTo(0);
    expect(picture.vector?.[1].x).toBeCloseTo(1000);
  });

  it('keeps the symbol on its true heading when the map is rotated', () => {
    expect(overlayPicture(project, { ...input, mapBearing: 60 }).aircraft?.rotationDeg).toBe(30);
  });

  it('draws labelled rings around the aircraft', () => {
    const { rings } = overlayPicture(project, input);
    expect(rings).toHaveLength(RANGE_RING_COUNT);
    for (const ring of rings) {
      expect(ring.points.length).toBeGreaterThan(90);
      expect(ring.label?.text).toMatch(/^\d/);
    }
    expect(rings.at(-1)?.label?.text).toMatch(/NM$/);
    // Rings are concentric and grow outwards.
    const radius = (i: number) => Math.abs(rings[i]?.points[0]?.y ?? 0);
    expect(radius(1)).toBeGreaterThan(radius(0));
  });

  it('honours the track vector and range ring switches', () => {
    const hidden = overlayPicture(project, {
      ...input,
      visibility: { ...ALL_LAYERS_VISIBLE, trackVector: false, rangeRings: false },
    });
    expect(hidden.vector).toBeNull();
    expect(hidden.rings).toEqual([]);
    expect(hidden.aircraft).not.toBeNull();
  });

  it('draws no vector when stationary', () => {
    const parked = { ...input, aircraft: { ...input.aircraft!, vectorEnd: null } };
    expect(overlayPicture(project, parked).vector).toBeNull();
  });
});
