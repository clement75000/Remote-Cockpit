import { err, ok, type Result } from '@remote-cockpit/shared';
import {
  isValidTileTemplate,
  type MapTerrainSource,
  type TerrainEncoding,
} from '../core/tile-source';
import type { CustomTileSourceError } from './tile-providers';

/**
 * Zoom 12 is about 25 m a pixel in Europe, which is what most of the data was measured at. The
 * tiles go on to 15, each level four times the downloads for the same shapes.
 */
export const DEFAULT_TERRAIN_MAX_ZOOM = 12;

/**
 * Terrain Tiles of the AWS Open Data programme (https://registry.opendata.aws/terrain-tiles/),
 * made by Mapzen from public elevation data. Free, no key. The credit on the map is short: the
 * full list its sources require is in THIRD-PARTY-NOTICES.md.
 */
export const terrariumTerrain: MapTerrainSource = {
  id: 'terrarium',
  name: 'Terrain Tiles',
  kind: 'raster-dem',
  encoding: 'terrarium',
  tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
  tileSize: 256,
  minZoom: 0,
  maxZoom: DEFAULT_TERRAIN_MAX_ZOOM,
  attribution: 'Terrain: Mapzen, USGS and others',
};

/** Any XYZ server of elevation tiles, e.g. a local one for offline use (NFR-15). */
export function customTerrainSource(
  template: string,
  attribution: string,
  encoding: TerrainEncoding,
  maxZoom = DEFAULT_TERRAIN_MAX_ZOOM,
): Result<MapTerrainSource, CustomTileSourceError> {
  if (!isValidTileTemplate(template)) return err({ kind: 'invalidTemplate', template });
  return ok({
    id: 'custom-terrain',
    name: 'Custom terrain',
    kind: 'raster-dem',
    encoding,
    tiles: [template],
    tileSize: 256,
    minZoom: 0,
    maxZoom,
    attribution,
  });
}
