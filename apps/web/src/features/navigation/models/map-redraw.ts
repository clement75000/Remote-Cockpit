import type { Feet, GeoPoint } from '@remote-cockpit/domain';

/**
 * Whether the moving map needs a new frame (pure; MapView supplies MapLibre's projection).
 *
 * Every frame is a WebGL frame, plus a GeoJSON update that MapLibre's workers re-tile. When the
 * browser runs on the simulator PC, that GPU and CPU time is taken from MSFS. So a frame is drawn
 * only when the picture visibly changes: the own-ship or the end of its track vector moved at least
 * two pixels on screen, or the icon or the map turned half a degree. In cruise that is one frame
 * every few seconds.
 */
export const MIN_MOVE_PX = 2;
export const MIN_TURN_DEG = 0.5;

/** What one frame of the own-ship drew. */
export interface OwnshipFrame {
  readonly position: GeoPoint;
  /** End of the track vector; `null` when stationary. */
  readonly vectorEnd: GeoPoint | null;
  readonly heading: number;
  /** Map bearing (track-up turns the map). */
  readonly bearing: number;
  readonly follow: boolean;
  /** Altitude; `null` when unknown. Flat maps draw nothing with it. */
  readonly altitudeFt: Feet | null;
}

/** Screen position of a point under the current camera, in CSS pixels. */
export type Project = (point: GeoPoint) => { readonly x: number; readonly y: number };

/** Angle between two bearings, in degrees (0-180). */
export function turnBetween(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function samePixel(project: Project, a: GeoPoint | null, b: GeoPoint | null): boolean {
  if (a === null || b === null) return a === b;
  const pa = project(a);
  const pb = project(b);
  return Math.hypot(pa.x - pb.x, pa.y - pb.y) < MIN_MOVE_PX;
}

/**
 * Whether `next` would look the same as `drawn`, to `MIN_MOVE_PX` and the half degree. A climb or
 * descent counts only on a map that shows altitude, `pixelsPerFoot` high.
 */
export function looksTheSame(
  project: Project,
  drawn: OwnshipFrame,
  next: OwnshipFrame,
  pixelsPerFoot = 0,
): boolean {
  const climbedFt = Math.abs((next.altitudeFt ?? 0) - (drawn.altitudeFt ?? 0));
  return (
    climbedFt * pixelsPerFoot < MIN_MOVE_PX &&
    drawn.follow === next.follow &&
    turnBetween(drawn.heading, next.heading) < MIN_TURN_DEG &&
    turnBetween(drawn.bearing, next.bearing) < MIN_TURN_DEG &&
    samePixel(project, drawn.position, next.position) &&
    samePixel(project, drawn.vectorEnd, next.vectorEnd)
  );
}
