import type { GeoPoint } from '@remote-cockpit/domain';
import type { Icao } from '../../core/airport/airport';

/**
 * Overpass QL queries. Inputs are already validated (ICAO pattern, finite coordinates), so the
 * interpolation cannot inject QL.
 */

/**
 * Aerodrome element(s) for an ICAO code, with their bounding box. Overpass accepts a single
 * geometry mode per `out` (`center` and `bb` together yield only `bb`), so the reference point is
 * derived from the box.
 */
export const aerodromeQuery = (icao: Icao): string =>
  `[out:json][timeout:25];nwr["aeroway"="aerodrome"]["icao"="${icao}"];out tags bb;`;

export interface BoundingBox {
  readonly south: number;
  readonly west: number;
  readonly north: number;
  readonly east: number;
}

const coord = (value: number): string => value.toFixed(6);

/** Every airside feature the airport model uses, inside the aerodrome's bounding box. */
export const airportFeaturesQuery = (bbox: BoundingBox): string =>
  [
    `[out:json][timeout:90][bbox:${coord(bbox.south)},${coord(bbox.west)},${coord(bbox.north)},${coord(bbox.east)}];`,
    '(',
    'way["aeroway"~"^(runway|taxiway|taxilane|apron|terminal|parking_position|holding_position)$"];',
    'node["aeroway"~"^(parking_position|gate|holding_position)$"];',
    'relation["aeroway"~"^(apron|terminal)$"];',
    ');',
    'out geom qt;',
  ].join('');

/** Aerodromes with an ICAO code within `radiusM` of a point. */
export const nearbyAerodromesQuery = (point: GeoPoint, radiusM: number): string =>
  `[out:json][timeout:25];nwr["aeroway"="aerodrome"]["icao"](around:${String(Math.round(radiusM))},${coord(point.lat)},${coord(point.lon)});out tags center;`;
