import { describe, expect, it } from 'vitest';
import type { LayerSpecification } from 'maplibre-gl';
import { resolveTheme } from '@remote-cockpit/ui';
import type { MapTileSourceDto } from '@remote-cockpit/shared';
import { followReducer, mapBearing } from '../models/map-camera';
import { buildMapStyle, ownshipFeatures, ownshipIconId } from '../models/map-style';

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
    expect(layer(style.layers, 'track-vector')).toMatchObject({
      paint: { 'line-color': night.theme.avNormal },
    });
    expect(layer(style.layers, 'basemap')).toMatchObject({
      paint: {
        'raster-brightness-max': night.map.brightnessMax,
        'raster-saturation': night.map.saturation,
      },
    });
    expect(layer(style.layers, 'ownship')).toMatchObject({
      layout: { 'icon-image': ownshipIconId('night') },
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

  it('carries the drawn own-ship, so a restyle does not blank the aircraft', () => {
    const day = resolveTheme({ kind: 'preset', id: 'day' });
    expect(buildMapStyle([OSM], day).sources.ownship).toEqual({
      type: 'geojson',
      data: ownshipFeatures(null, 0, null),
    });
    const ownship = ownshipFeatures({ lat: 49, lon: 2.5 }, 90, { lat: 49, lon: 2.6 });
    expect(buildMapStyle([OSM], day, { ownship }).sources.ownship).toEqual({
      type: 'geojson',
      data: ownship,
    });
  });

  it('draws no base map when the server configures none', () => {
    const style = buildMapStyle([], resolveTheme({ kind: 'preset', id: 'dark' }));
    expect(style.sources.basemap).toBeUndefined();
    expect(layer(style.layers, 'basemap')).toBeUndefined();
    expect(layer(style.layers, 'ownship')).toBeDefined();
  });
});

describe('ownshipFeatures', () => {
  const at = { lat: 49, lon: 2.5 };

  it('is empty without a position', () => {
    expect(ownshipFeatures(null, 0, null).features).toEqual([]);
  });

  it('places the aircraft with its heading, and the track vector when moving', () => {
    const parked = ownshipFeatures(at, 268, null);
    expect(parked.features).toEqual([
      {
        type: 'Feature',
        properties: { kind: 'aircraft', heading: 268 },
        geometry: { type: 'Point', coordinates: [2.5, 49] },
      },
    ]);
    const moving = ownshipFeatures(at, 90, { lat: 49, lon: 2.6 });
    expect(moving.features.map((f) => f.properties.kind)).toEqual(['trackVector', 'aircraft']);
    expect(moving.features[0]?.geometry).toEqual({
      type: 'LineString',
      coordinates: [
        [2.5, 49],
        [2.6, 49],
      ],
    });
  });
});
