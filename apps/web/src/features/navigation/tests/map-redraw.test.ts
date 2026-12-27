import { describe, expect, it } from 'vitest';
import { feet, geoPoint, type GeoPoint } from '@remote-cockpit/domain';
import { looksTheSame, turnBetween, type OwnshipFrame, type Project } from '../models/map-redraw';

const point = (lat: number, lon: number): GeoPoint => {
  const result = geoPoint(lat, lon);
  if (!result.ok) throw new Error('invalid test point');
  return result.value;
};

/** 100 000 px per degree: 0.00001° is one pixel. */
const project: Project = (p) => ({ x: p.lon * 100_000, y: -p.lat * 100_000 });

const frame: OwnshipFrame = {
  position: point(49, 2),
  vectorEnd: point(49.01, 2),
  heading: 90,
  bearing: 0,
  follow: true,
  altitudeFt: feet(3_000),
};

describe('moving map redraw', () => {
  it('skips a frame that would look the same', () => {
    expect(looksTheSame(project, frame, { ...frame })).toBe(true);
    const subPixel = { ...frame, position: point(49.000_005, 2.000_005), heading: 90.3 };
    expect(looksTheSame(project, frame, subPixel)).toBe(true);
  });

  it('draws when the own-ship moves two pixels on screen, not one', () => {
    expect(looksTheSame(project, frame, { ...frame, position: point(49, 2.000_01) })).toBe(true);
    expect(looksTheSame(project, frame, { ...frame, position: point(49, 2.000_02) })).toBe(false);
  });

  it('draws when the track vector changes length, appears or disappears', () => {
    expect(looksTheSame(project, frame, { ...frame, vectorEnd: point(49.0101, 2) })).toBe(false);
    expect(looksTheSame(project, frame, { ...frame, vectorEnd: null })).toBe(false);
    const parked = { ...frame, vectorEnd: null };
    expect(looksTheSame(project, parked, { ...parked })).toBe(true);
  });

  it('draws when the icon or the map turns half a degree, across north too', () => {
    expect(looksTheSame(project, frame, { ...frame, heading: 90.5 })).toBe(false);
    expect(looksTheSame(project, frame, { ...frame, bearing: 359.4 })).toBe(false);
    expect(looksTheSame(project, { ...frame, bearing: 359.9 }, { ...frame, bearing: 0.1 })).toBe(
      true,
    );
  });

  it('draws a climb only on a map that shows altitude, once it is two pixels high', () => {
    const higher = { ...frame, altitudeFt: feet(3_100) };
    expect(looksTheSame(project, frame, higher)).toBe(true);
    expect(looksTheSame(project, frame, higher, 0.01)).toBe(true);
    expect(looksTheSame(project, frame, higher, 0.02)).toBe(false);
  });

  it('draws when follow is switched', () => {
    expect(looksTheSame(project, frame, { ...frame, follow: false })).toBe(false);
  });

  it('measures turns the short way round', () => {
    expect(turnBetween(350, 10)).toBe(20);
    expect(turnBetween(10, 350)).toBe(20);
    expect(turnBetween(0, 180)).toBe(180);
    expect(turnBetween(720, 0)).toBe(0);
  });
});
