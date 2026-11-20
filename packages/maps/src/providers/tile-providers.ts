import { err, ok, type Result } from '@remote-cockpit/shared';
import { isValidTileTemplate, type MapTileSource } from '../core/tile-source';

/**
 * OpenStreetMap standard tiles. Free for light use under the OSM Tile Usage Policy
 * (https://operations.osmfoundation.org/policies/tiles/): attribution is mandatory and heavy use
 * needs another provider or a self-hosted server (`customTileSource`).
 */
export const openStreetMapTiles: MapTileSource = {
  id: 'openstreetmap',
  name: 'OpenStreetMap',
  kind: 'raster',
  tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
  tileSize: 256,
  minZoom: 0,
  maxZoom: 19,
  attribution: '© OpenStreetMap contributors',
};

export interface CustomTileSourceError {
  readonly kind: 'invalidTemplate';
  readonly template: string;
}

/** Any XYZ raster tile server, e.g. a local tile server for offline use (NFR-15). */
export function customTileSource(
  template: string,
  attribution: string,
  maxZoom = 19,
): Result<MapTileSource, CustomTileSourceError> {
  if (!isValidTileTemplate(template)) return err({ kind: 'invalidTemplate', template });
  return ok({
    id: 'custom',
    name: 'Custom tiles',
    kind: 'raster',
    tiles: [template],
    tileSize: 256,
    minZoom: 0,
    maxZoom,
    attribution,
  });
}
