import type { GeoPoint } from '@remote-cockpit/domain';

/**
 * Local planar geometry for airport-scale work. Points are projected onto the tangent plane at an
 * origin with the gnomonic projection, which maps great circles to straight lines: a runway
 * centreline given only by its two thresholds is then exactly straight, whatever its length.
 * Scale error grows with the square of the distance from the origin (about 1 mm at 5 km), and
 * locating the aircraft projects around the aircraft itself, so the FR-NAV-04 budget (< 5 m) is
 * never consumed here.
 */
export interface PlanarPoint {
  readonly x: number; // metres east of the origin
  readonly y: number; // metres north of the origin
}

const EARTH_RADIUS_M = 6_371_008.8;
const RAD = Math.PI / 180;

export interface Projection {
  readonly toPlane: (point: GeoPoint) => PlanarPoint;
}

export function projectionAt(origin: GeoPoint): Projection {
  const sinLat0 = Math.sin(origin.lat * RAD);
  const cosLat0 = Math.cos(origin.lat * RAD);
  return {
    toPlane: (point) => {
      const sinLat = Math.sin(point.lat * RAD);
      const cosLat = Math.cos(point.lat * RAD);
      const dLon = (point.lon - origin.lon) * RAD;
      const cosC = sinLat0 * sinLat + cosLat0 * cosLat * Math.cos(dLon);
      // Airport features are kilometres from the origin, far from the projection's horizon.
      const k = EARTH_RADIUS_M / Math.max(cosC, 1e-6);
      return {
        x: k * cosLat * Math.sin(dLon),
        y: k * (cosLat0 * sinLat - sinLat0 * cosLat * Math.cos(dLon)),
      };
    },
  };
}

export interface SegmentProjection {
  /** Distance from the point to the closest point of the segment. */
  readonly distance: number;
  /** Position of that closest point along the segment, 0 (start) to 1 (end). */
  readonly t: number;
  /** Positive when the point lies right of the segment's direction of travel. */
  readonly side: 1 | -1 | 0;
}

export function projectOnSegment(
  p: PlanarPoint,
  a: PlanarPoint,
  b: PlanarPoint,
): SegmentProjection {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const raw = lengthSq === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq;
  const t = Math.max(0, Math.min(1, raw));
  const cx = a.x + t * dx;
  const cy = a.y + t * dy;
  // Cross product sign: direction x (point - start). Negative = clockwise = right-hand side.
  const cross = dx * (p.y - a.y) - dy * (p.x - a.x);
  return {
    distance: Math.hypot(p.x - cx, p.y - cy),
    t,
    side: cross < 0 ? 1 : cross > 0 ? -1 : 0,
  };
}

export interface PolylineProjection extends SegmentProjection {
  /** Distance along the polyline from its first point to the closest point. */
  readonly along: number;
  /** Total polyline length. */
  readonly length: number;
}

/** Closest point of a polyline to `p`. `null` for polylines with fewer than two points. */
export function projectOnPolyline(
  p: PlanarPoint,
  line: readonly PlanarPoint[],
): PolylineProjection | null {
  let best: PolylineProjection | null = null;
  let travelled = 0;
  const segmentLengths: number[] = [];
  for (let i = 1; i < line.length; i += 1) {
    const a = line[i - 1];
    const b = line[i];
    if (!a || !b) continue;
    const segmentLength = Math.hypot(b.x - a.x, b.y - a.y);
    segmentLengths.push(segmentLength);
    const projection = projectOnSegment(p, a, b);
    if (!best || projection.distance < best.distance) {
      best = { ...projection, along: travelled + projection.t * segmentLength, length: 0 };
    }
    travelled += segmentLength;
  }
  return best ? { ...best, length: travelled } : null;
}

/** Ray casting; the ring may be open or closed. */
export function pointInPolygon(p: PlanarPoint, ring: readonly PlanarPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i];
    const b = ring[j];
    if (!a || !b) continue;
    const crosses =
      a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}
