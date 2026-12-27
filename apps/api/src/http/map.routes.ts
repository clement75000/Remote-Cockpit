import type { FastifyPluginAsync } from 'fastify';
import type { MapTerrainSource, MapTileSource } from '@remote-cockpit/maps';
import {
  customTerrainSource,
  customTileSource,
  openStreetMapTiles,
  terrariumTerrain,
} from '@remote-cockpit/maps/providers';
import type { MapSourcesResponse } from '@remote-cockpit/shared';
import type { MapTerrainSetting, MapTilesSetting } from '../config';

/** Resolves the configured base map (ADR-0006). Config validation guarantees a valid template. */
export function resolveMapSources(setting: MapTilesSetting): readonly MapTileSource[] {
  switch (setting.kind) {
    case 'openstreetmap':
      return [openStreetMapTiles];
    case 'none':
      return [];
    case 'custom': {
      const source = customTileSource(setting.url, setting.attribution, setting.maxZoom);
      return source.ok ? [source.value] : [];
    }
  }
}

/** Resolves the configured ground heights (ADR-0025); `null` = the 3D view stays flat. */
export function resolveMapTerrain(setting: MapTerrainSetting): MapTerrainSource | null {
  switch (setting.kind) {
    case 'terrarium':
      return terrariumTerrain;
    case 'none':
      return null;
    case 'custom': {
      const { url, attribution, encoding, maxZoom } = setting;
      const source = customTerrainSource(url, attribution, encoding, maxZoom);
      return source.ok ? source.value : null;
    }
  }
}

export interface MapRoutesOptions {
  readonly sources: readonly MapTileSource[];
  readonly terrain: MapTerrainSource | null;
}

export const mapRoutes: FastifyPluginAsync<MapRoutesOptions> = (server, options) => {
  const { sources, terrain } = options;
  server.get('/map/sources', (): MapSourcesResponse => ({
    sources: sources.map((source) => ({ ...source, tiles: [...source.tiles] })),
    terrain: terrain && { ...terrain, tiles: [...terrain.tiles] },
  }));
  return Promise.resolve();
};
