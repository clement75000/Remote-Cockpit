import { err, ok, type Result } from '@remote-cockpit/shared';
import { degreesTrue, meters, type DegreesTrue, type Meters } from './units';

/** WGS84 position in decimal degrees. */
export interface GeoPoint {
  readonly lat: number;
  readonly lon: number;
}

export interface GeoPointError {
  readonly kind: 'invalidLatitude' | 'invalidLongitude';
  readonly value: number;
}

const EARTH_RADIUS_METERS = 6_371_008.8;
const toRadians = (deg: number): number => (deg * Math.PI) / 180;
const toDegrees = (rad: number): number => (rad * 180) / Math.PI;

export function geoPoint(lat: number, lon: number): Result<GeoPoint, GeoPointError> {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return err({ kind: 'invalidLatitude', value: lat });
  }
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    return err({ kind: 'invalidLongitude', value: lon });
  }
  return ok({ lat, lon });
}

/** Great-circle distance (haversine). Error well under 0.5%: ample for display and taxi tracking. */
export function distanceBetween(a: GeoPoint, b: GeoPoint): Meters {
  const dLat = toRadians(b.lat - a.lat);
  const dLon = toRadians(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLon / 2) ** 2;
  return meters(2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h))));
}

/** Initial great-circle bearing from `from` to `to`. */
export function initialBearing(from: GeoPoint, to: GeoPoint): DegreesTrue {
  const phi1 = toRadians(from.lat);
  const phi2 = toRadians(to.lat);
  const dLon = toRadians(to.lon - from.lon);
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return degreesTrue(toDegrees(Math.atan2(y, x)));
}

/** Point reached from `from` after `distance` along the initial great-circle `bearing`. */
export function destinationPoint(from: GeoPoint, bearing: number, distance: Meters): GeoPoint {
  const delta = distance / EARTH_RADIUS_METERS;
  const theta = toRadians(bearing);
  const phi1 = toRadians(from.lat);
  const lambda1 = toRadians(from.lon);
  const phi2 = Math.asin(
    Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta),
  );
  const lambda2 =
    lambda1 +
    Math.atan2(
      Math.sin(theta) * Math.sin(delta) * Math.cos(phi1),
      Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2),
    );
  const lon = ((toDegrees(lambda2) + 540) % 360) - 180;
  return { lat: toDegrees(phi2), lon };
}
