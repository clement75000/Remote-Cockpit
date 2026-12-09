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

export const EARTH_RADIUS_METERS = 6_371_008.8;
export const toRadians = (deg: number): number => (deg * Math.PI) / 180;
/** Any angle into [0, 360), without the finiteness check of the unit factories. */
export const wrapDegrees = (deg: number): number => ((deg % 360) + 360) % 360;

/** Smallest absolute difference between two headings, 0..180. */
export function headingDifference(a: number, b: number): number {
  const d = Math.abs(wrapDegrees(a - b));
  return d > 180 ? 360 - d : d;
}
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

export interface TrackPosition {
  /** Distance from the great circle `from → to`; positive right of the direction of travel. */
  readonly crossTrack: Meters;
  /** Distance from `from` to the point abeam, along the great circle (negative if behind). */
  readonly alongTrack: Meters;
}

/** Cross-track and along-track distance of `point` relative to the great circle `from → to`. */
export function trackPosition(from: GeoPoint, to: GeoPoint, point: GeoPoint): TrackPosition {
  const d13 = distanceBetween(from, point) / EARTH_RADIUS_METERS;
  const theta13 = toRadians(initialBearing(from, point));
  const theta12 = toRadians(initialBearing(from, to));
  const xt = Math.asin(Math.max(-1, Math.min(1, Math.sin(d13) * Math.sin(theta13 - theta12))));
  const cosRatio = Math.cos(d13) / Math.max(1e-12, Math.cos(xt));
  const at = Math.acos(Math.max(-1, Math.min(1, cosRatio)));
  const sign = Math.cos(theta13 - theta12) < 0 ? -1 : 1;
  return {
    crossTrack: meters(xt * EARTH_RADIUS_METERS),
    alongTrack: meters(sign * at * EARTH_RADIUS_METERS),
  };
}
