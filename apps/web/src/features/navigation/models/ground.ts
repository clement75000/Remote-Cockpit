import { meters, type Meters } from '@remote-cockpit/domain';
import { nearestCopy, type MercatorPoint } from './mercator';
import type { ScenePoint } from './scene-projection';

/**
 * The ground under the 3D path (pure): how high it is, and what it hides. The overlay is a flat
 * canvas above the map, so nothing in WebGL covers its marks: the picture asks here instead.
 */
export type GroundHeight = (at: MercatorPoint) => Meters;

/**
 * The path's altitudes are barometric and an airport's is rounded, while the terrain is a model a
 * few metres off: this far under the ground still counts as on it, or a runway would swallow the
 * ends of the path.
 */
export const GROUND_TOLERANCE = meters(60);

/** No ground is higher (Everest, rounded up): a line of sight above it is clear. */
const HIGHEST_GROUND_M = 9_000;
/** Heights read along one line of sight. A frame reads a few hundred, in well under 1 ms. */
const STEPS = 24;

/**
 * The lowest altitude at which a mark at `at` is seen from the camera, over whatever stands between
 * the two: one walk along the line of sight tells how much of a pole shows. At least the ground.
 */
export function lowestVisible(camera: ScenePoint, at: MercatorPoint, height: GroundHeight): Meters {
  const x = nearestCopy(at.x, camera.x);
  let lowest: number = height(at);
  // Beyond this share of the way to the camera the line is above any mountain.
  const last = Math.min(0.95, HIGHEST_GROUND_M / Math.max(1, camera.altitude));
  for (let step = 1; step <= STEPS; step += 1) {
    const t = (last * step) / STEPS;
    const ground = height({ x: x + (camera.x - x) * t, y: at.y + (camera.y - at.y) * t });
    lowest = Math.max(lowest, (ground - t * camera.altitude) / (1 - t));
  }
  return meters(lowest);
}

/** Heights read across the view, a side: enough to find a range, not every summit. */
const GRID = 9;
/** The highest ground counts in steps, so that a small move does not move the vertical scale. */
const TOP_STEP_M = 500;

/** The highest ground within `reach` of a place, rounded up. */
export function highestGround(center: MercatorPoint, reach: number, height: GroundHeight): Meters {
  let top = 0;
  for (let i = 0; i < GRID; i += 1)
    for (let j = 0; j < GRID; j += 1) {
      const offset = (k: number) => reach * ((2 * k) / (GRID - 1) - 1);
      top = Math.max(top, height({ x: center.x + offset(i), y: center.y + offset(j) }));
    }
  return meters(Math.ceil(top / TOP_STEP_M) * TOP_STEP_M);
}
