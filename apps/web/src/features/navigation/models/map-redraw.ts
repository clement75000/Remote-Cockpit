import type { GeoPoint } from '@remote-cockpit/domain';

/**
 * Whether the moving map needs a new frame (pure; MapView supplies MapLibre's projection).
 *
 * Every frame is a WebGL frame, plus a GeoJSON update that MapLibre's workers re-tile. When the
 * browser runs on the simulator PC, that GPU and CPU time is taken from MSFS. So a frame is drawn
 * only when the picture visibly changes: the own-ship or the end of its track vector moved at least
 * a pixel on screen, or the icon or the map turned half a degree. At taxi speed and zoom that is a
 * few frames a second; in cruise it is one every few seconds.
 */
export const MIN_MOVE_PX = 1;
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

/** Whether `next` would look the same as `drawn`, to the pixel and the half degree. */
export function looksTheSame(project: Project, drawn: OwnshipFrame, next: OwnshipFrame): boolean {
  return (
    drawn.follow === next.follow &&
    turnBetween(drawn.heading, next.heading) < MIN_TURN_DEG &&
    turnBetween(drawn.bearing, next.bearing) < MIN_TURN_DEG &&
    samePixel(project, drawn.position, next.position) &&
    samePixel(project, drawn.vectorEnd, next.vectorEnd)
  );
}
