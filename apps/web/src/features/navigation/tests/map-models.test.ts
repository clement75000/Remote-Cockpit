import { describe, expect, it } from 'vitest';
import type { LayerSpecification } from 'maplibre-gl';
import { resolveTheme } from '@remote-cockpit/ui';
import type { MapTileSourceDto } from '@remote-cockpit/shared';
import { followReducer, mapBearing } from '../models/map-camera';
import { buildMapStyle } from '../models/map-style';

const OSM: MapTileSourceDto = {
  id: 'openstreetmap',
  name: 'OpenStreetMap',
  kind: 'raster',
  tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
  tileSize: 256,
  minZoom: 0,
  maxZoom: 19,
  attribution: '© OpenStreetMap contributors',
};

const layer = (layers: LayerSpecification[], id: string) => layers.find((l) => l.id === id);

describe('map camera', () => {
  it('rotates the map only in track-up', () => {
    expect(mapBearing('northUp', 123)).toBe(0);
    expect(mapBearing('trackUp', 123)).toBe(123);
  });

  it('stops following on user movement and resumes on recenter', () => {
    expect(followReducer(true, { type: 'userMoved' })).toBe(false);
    expect(followReducer(false, { type: 'recenter' })).toBe(true);
  });
});

describe('buildMapStyle', () => {
  it('takes every colour and the tile toning from the theme', () => {
    const night = resolveTheme({ kind: 'preset', id: 'night' });
    const style = buildMapStyle([OSM], night);
    expect(layer(style.layers, 'background')).toMatchObject({
      paint: { 'background-color': night.theme.colorNeutralBackground1 },
    });
    expect(layer(style.layers, 'basemap')).toMatchObject({
      paint: {
        'raster-brightness-max': night.map.brightnessMax,
        'raster-saturation': night.map.saturation,
      },
    });
  });

  it('carries the source attribution and zoom range', () => {
    const style = buildMapStyle([OSM], resolveTheme({ kind: 'preset', id: 'day' }));
    expect(style.sources.basemap).toMatchObject({
      type: 'raster',
      attribution: '© OpenStreetMap contributors',
      maxzoom: 19,
    });
  });

  it('leaves the own-ship, track vector and range rings to the overlay', () => {
    const style = buildMapStyle([OSM], resolveTheme({ kind: 'preset', id: 'day' }));
    expect(Object.keys(style.sources)).not.toContain('ownship');
    expect(Object.keys(style.sources)).not.toContain('range-rings');
  });

  it('draws no base map when the server configures none', () => {
    const style = buildMapStyle([], resolveTheme({ kind: 'preset', id: 'dark' }));
    expect(style.sources.basemap).toBeUndefined();
    expect(layer(style.layers, 'basemap')).toBeUndefined();
    expect(layer(style.layers, 'background')).toBeDefined();
  });
});
