import type { FastifyPluginAsync } from 'fastify';
import type { PairingService } from '@remote-cockpit/application';
import type { MapTileSource } from '@remote-cockpit/maps';
import { customTileSource, openStreetMapTiles } from '@remote-cockpit/maps/providers';
import type { MapSourcesResponse } from '@remote-cockpit/shared';
import type { MapTilesSetting } from '../config';
import { requireDevice } from './auth';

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

export interface MapRoutesOptions {
  readonly sources: readonly MapTileSource[];
  readonly pairing: PairingService;
}

export const mapRoutes: FastifyPluginAsync<MapRoutesOptions> = (server, options) => {
  server.addHook('onRequest', requireDevice(options.pairing));
  server.get('/map/sources', (): MapSourcesResponse => ({
    sources: options.sources.map((source) => ({ ...source, tiles: [...source.tiles] })),
  }));
  return Promise.resolve();
};
