/**
 * Base-map tile source (ADR-0006). Providers produce these; the renderer only consumes them, so
 * swapping OpenStreetMap for a self-hosted, offline or commercial source is a configuration change.
 */
export interface MapTileSource extends TileSet {
  readonly kind: 'raster';
}

/** How the red, green and blue of a pixel hold its height. */
export type TerrainEncoding = 'terrarium' | 'mapbox';

/** Heights of the ground as image tiles, for the 3D view (ADR-0025). */
export interface MapTerrainSource extends TileSet {
  readonly kind: 'raster-dem';
  readonly encoding: TerrainEncoding;
}

/** Tiles of either kind. */
interface TileSet {
  readonly id: string;
  readonly name: string;
  /** URL templates with `{z}`, `{x}`, `{y}` placeholders. */
  readonly tiles: readonly string[];
  readonly tileSize: 256 | 512;
  readonly minZoom: number;
  readonly maxZoom: number;
  /** Must be displayed on the map whenever the source is visible (licence requirement). */
  readonly attribution: string;
}

/** `{z}`, then `{x}` and `{y}` in either order. indexOf: `.*` between them would backtrack. */
const hasPlaceholders = (template: string): boolean => {
  const z = template.indexOf('{z}');
  return z >= 0 && template.includes('{x}', z + 3) && template.includes('{y}', z + 3);
};
/** http(s)://host[:port]/… with no whitespace. Pure regex: this package has no host APIs. */
const HTTP_URL = /^https?:\/\/[a-z0-9.-]+(:\d{1,5})?(\/\S*)?$/i;

/** A tile URL template must be http(s) and contain `{z}`, `{x}` and `{y}`. */
export const isValidTileTemplate = (template: string): boolean =>
  hasPlaceholders(template) && HTTP_URL.test(template);
