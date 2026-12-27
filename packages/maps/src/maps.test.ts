import { describe, expect, it } from 'vitest';
import { distanceBetween, initialBearing } from '@remote-cockpit/domain';
import {
  MAX_EXTRAPOLATION_MS,
  isValidTileTemplate,
  motionSample,
  predictPosition,
  trackVectorEnd,
} from './core';
import {
  customTerrainSource,
  customTileSource,
  openStreetMapTiles,
  terrariumTerrain,
} from './providers';

const LFPG = { lat: 49.0097, lon: 2.5479 };

describe('predictPosition', () => {
  it('dead-reckons along track at ground speed', () => {
    const sample = motionSample(LFPG, 90, 360); // 360 kt = 0.1 NM/s
    const predicted = predictPosition(sample, 1_000);
    expect(distanceBetween(LFPG, predicted)).toBeCloseTo(185.2, 0);
    expect(initialBearing(LFPG, predicted)).toBeCloseTo(90, 0);
  });

  it('caps extrapolation and ignores negative or zero elapsed time', () => {
    const sample = motionSample(LFPG, 0, 360);
    const atCap = predictPosition(sample, MAX_EXTRAPOLATION_MS);
    expect(predictPosition(sample, 60_000)).toEqual(atCap);
    expect(predictPosition(sample, -50)).toBe(LFPG);
    expect(predictPosition(motionSample(LFPG, 0, 0), 500)).toBe(LFPG);
  });

  it('treats negative ground speed as stationary', () => {
    expect(motionSample(LFPG, 10, -3).groundSpeed).toBe(0);
  });
});

describe('trackVectorEnd', () => {
  it('ends where the aircraft will be after the given minutes', () => {
    const end = trackVectorEnd(motionSample(LFPG, 270, 240), 1); // 4 NM
    expect(end).not.toBeNull();
    if (!end) return;
    expect(distanceBetween(LFPG, end) / 1852).toBeCloseTo(4, 2);
    expect(initialBearing(LFPG, end)).toBeCloseTo(270, 0);
  });

  it('is absent while stationary', () => {
    expect(trackVectorEnd(motionSample(LFPG, 0, 1.5), 1)).toBeNull();
  });
});

describe('tile sources', () => {
  it('validates XYZ templates', () => {
    expect(isValidTileTemplate('https://tile.openstreetmap.org/{z}/{x}/{y}.png')).toBe(true);
    expect(isValidTileTemplate('http://localhost:8080/tiles/{z}/{y}/{x}')).toBe(true);
    expect(isValidTileTemplate('https://example.com/{z}/{x}.png')).toBe(false);
    expect(isValidTileTemplate('file:///tiles/{z}/{x}/{y}.png')).toBe(false);
    expect(isValidTileTemplate('{z}{x}{y}')).toBe(false);
    // {x} and {y} must come after {z}.
    expect(isValidTileTemplate('https://example.com/{x}/{y}/{z}.png')).toBe(false);
    expect(isValidTileTemplate('https://example.com/{x}/{z}/{y}.png')).toBe(false);
    expect(isValidTileTemplate('https://example.com/{z}/{x}/{z}/{y}.png')).toBe(true);
  });

  it('validates a long malformed template in linear time', () => {
    const started = Date.now();
    expect(isValidTileTemplate(`https://example.com/${'{z}'.repeat(100_000)}`)).toBe(false);
    expect(Date.now() - started).toBeLessThan(500);
  });

  it('provides OpenStreetMap with its mandatory attribution', () => {
    expect(openStreetMapTiles.attribution).toContain('OpenStreetMap contributors');
    expect(isValidTileTemplate(openStreetMapTiles.tiles[0] ?? '')).toBe(true);
  });

  it('builds custom sources and rejects invalid templates', () => {
    expect(customTileSource('http://localhost:8080/{z}/{x}/{y}.png', '© Me', 16)).toMatchObject({
      ok: true,
      value: { id: 'custom', maxZoom: 16, attribution: '© Me' },
    });
    expect(customTileSource('nope', '© Me')).toEqual({
      ok: false,
      error: { kind: 'invalidTemplate', template: 'nope' },
    });
  });

  it('provides terrain with its credit, and custom terrain in either encoding', () => {
    expect(terrariumTerrain).toMatchObject({ kind: 'raster-dem', encoding: 'terrarium' });
    expect(terrariumTerrain.attribution).toContain('Mapzen');
    expect(isValidTileTemplate(terrariumTerrain.tiles[0] ?? '')).toBe(true);
    expect(
      customTerrainSource('http://localhost:8080/{z}/{x}/{y}.png', '© Me', 'mapbox'),
    ).toMatchObject({ ok: true, value: { encoding: 'mapbox', attribution: '© Me', maxZoom: 12 } });
    expect(customTerrainSource('nope', '© Me', 'terrarium')).toEqual({
      ok: false,
      error: { kind: 'invalidTemplate', template: 'nope' },
    });
  });
});
