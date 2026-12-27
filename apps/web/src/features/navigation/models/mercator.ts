import { EARTH_RADIUS_METERS, toRadians, type GeoPoint } from '@remote-cockpit/domain';

/**
 * Web Mercator as MapLibre draws it: the world is the unit square, x to the east and y to the
 * south. Needed where the app draws in the map's own space (the 3D vertical path).
 */
export interface MercatorPoint {
  readonly x: number;
  readonly y: number;
}

const EARTH_CIRCUMFERENCE_M = 2 * Math.PI * EARTH_RADIUS_METERS;
const TILE_SIZE_PX = 512;

export function toMercator({ lat, lon }: GeoPoint): MercatorPoint {
  const y = Math.log(Math.tan(Math.PI / 4 + toRadians(lat) / 2)) / Math.PI;
  return { x: (lon + 180) / 360, y: (1 - y) / 2 };
}

export function fromMercator({ x, y }: MercatorPoint): GeoPoint {
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;
  return { lat, lon: x * 360 - 180 };
}

/** Mercator units in one metre at a latitude. */
export const mercatorPerMeter = (lat: number): number =>
  1 / (EARTH_CIRCUMFERENCE_M * Math.cos(toRadians(lat)));

/** Mercator units in one screen pixel, where the camera looks. */
export const mercatorPerPixel = (zoom: number): number => 1 / (TILE_SIZE_PX * 2 ** zoom);

/** The copy of `x` nearest to `near`: the world repeats every unit, so a leg may cross 180°. */
export const nearestCopy = (x: number, near: number): number => x - Math.round(x - near);
