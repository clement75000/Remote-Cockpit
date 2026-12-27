import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import type { MapTerrainSourceDto } from '@remote-cockpit/shared';
import type { BuiltTheme } from '@remote-cockpit/ui';
import { demTileUrl } from './dem-tiles';

export const TERRAIN_SOURCE = 'terrain';
export const RELIEF_SOURCE = 'terrain-relief';

/** The ground in relief: only on the 3D view of the vertical path (ADR-0025). */
export interface MapTerrain {
  readonly source: MapTerrainSourceDto;
  /** The vertical scale to start a new style with; the scene keeps it up to date from there. */
  readonly exaggeration: () => number;
}

/**
 * The shape of the ground and the shading drawn from it, a source for each as MapLibre advises. It
 * loads the shape one zoom level coarser than the size of its tiles asks for. The shading is told
 * the same coarser size: both then use the same tiles, which halves the downloads, and the hills
 * only look a little softer.
 */
export function terrainStyle(
  terrain: MapTerrain | null,
): Pick<StyleSpecification, 'sources' | 'terrain'> {
  if (!terrain) return { sources: {} };
  const { source } = terrain;
  const dem = {
    type: 'raster-dem' as const,
    tiles: source.tiles.map((url) => demTileUrl(url, source.encoding)),
    tileSize: source.tileSize,
    minzoom: source.minZoom,
    maxzoom: source.maxZoom,
    encoding: source.encoding,
    attribution: source.attribution,
  };
  return {
    sources: { [TERRAIN_SOURCE]: dem, [RELIEF_SOURCE]: { ...dem, tileSize: 2 * source.tileSize } },
    terrain: { source: TERRAIN_SOURCE, exaggeration: terrain.exaggeration() },
  };
}

/**
 * Light and shade, never a colour for a height (`ReliefTuning`). Lit from the north-west of the
 * map, not of the screen, so turning the map does not redraw every tile.
 */
export function reliefLayers({ map: { relief } }: BuiltTheme): LayerSpecification[] {
  return [
    {
      id: RELIEF_SOURCE,
      type: 'hillshade',
      source: RELIEF_SOURCE,
      paint: {
        'hillshade-illumination-anchor': 'map',
        'hillshade-exaggeration': relief.strength,
        'hillshade-shadow-color': relief.shade,
        'hillshade-accent-color': relief.shade,
        'hillshade-highlight-color': relief.light,
      },
    },
  ];
}
