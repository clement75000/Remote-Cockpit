/**
 * Base-map tile source (ADR-0006). Providers produce these; the renderer only consumes them, so
 * swapping OpenStreetMap for a self-hosted, offline or commercial source is a configuration change.
 */
export interface MapTileSource {
  readonly id: string;
  readonly name: string;
  readonly kind: 'raster';
  /** URL templates with `{z}`, `{x}`, `{y}` placeholders. */
  readonly tiles: readonly string[];
  readonly tileSize: 256 | 512;
  readonly minZoom: number;
  readonly maxZoom: number;
  /** Must be displayed on the map whenever the source is visible (licence requirement). */
  readonly attribution: string;
}

const PLACEHOLDERS = /\{z\}.*\{x\}.*\{y\}|\{z\}.*\{y\}.*\{x\}/;
/** http(s)://host[:port]/… with no whitespace. Pure regex: this package has no host APIs. */
const HTTP_URL = /^https?:\/\/[a-z0-9.-]+(:\d{1,5})?(\/\S*)?$/i;

/** A tile URL template must be http(s) and contain `{z}`, `{x}` and `{y}`. */
export const isValidTileTemplate = (template: string): boolean =>
  PLACEHOLDERS.test(template) && HTTP_URL.test(template);
