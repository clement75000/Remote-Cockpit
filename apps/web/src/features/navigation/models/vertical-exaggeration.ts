import type { Meters } from '@remote-cockpit/domain';
import { MAX_PITCH_3D } from './map-camera';
import { mercatorPerMeter, mercatorPerPixel } from './mercator';

/**
 * How much the 3D view stretches altitude. An airliner's route is a hundred times longer than it
 * is high, so at true scale the path lies flat on a zoomed-out map; stretched too much on a
 * zoomed-in one, it leaves the top of the screen and passes the camera. The factor therefore steps
 * with the zoom.
 *
 * The one source of the vertical scale: everything drawn at an altitude in the 3D view (path,
 * poles, aircraft, terrain) uses the same factor, or heights could not be compared.
 */
export const EXAGGERATION_STEPS = [1, 2, 5, 10, 20] as const;
export type Exaggeration = (typeof EXAGGERATION_STEPS)[number];

/** The top of the path stays below this share of the camera's height above what it looks at. */
export const MAX_SHARE_OF_CAMERA = 0.6;
/** The factor changes only this far past a step boundary, so it never flickers around one. */
export const STEP_MARGIN = 0.15;

/** MapLibre's field of view: the camera is 1.5 map heights away from what it looks at. */
const CAMERA_DISTANCE_IN_HEIGHTS = 1.5;

export interface ExaggerationInput {
  readonly zoom: number;
  readonly latitude: number;
  /** Height of the map, in CSS pixels. */
  readonly viewportHeightPx: number;
  /** Highest point of the path. */
  readonly top: Meters;
}

/** Height of the camera above what it looks at, in metres, at the steepest tilt (its lowest). */
export function cameraHeightM({
  zoom,
  latitude,
  viewportHeightPx,
}: Omit<ExaggerationInput, 'top'>): number {
  const metersPerPixel = mercatorPerPixel(zoom) / mercatorPerMeter(latitude);
  const lowest = Math.cos((MAX_PITCH_3D * Math.PI) / 180);
  return CAMERA_DISTANCE_IN_HEIGHTS * viewportHeightPx * lowest * metersPerPixel;
}

/** The factor for a view, given the one shown so far (`null` at first). Never below true scale. */
export function verticalExaggeration(
  input: ExaggerationInput,
  current: Exaggeration | null,
): Exaggeration {
  const limit = MAX_SHARE_OF_CAMERA * cameraHeightM(input);
  const largest = (share: number): Exaggeration =>
    EXAGGERATION_STEPS.findLast((step) => step * input.top <= limit * share) ?? 1;
  const wanted = largest(1);
  if (current === null || wanted === current) return wanted;
  if (wanted < current) return current * input.top <= limit * (1 + STEP_MARGIN) ? current : wanted;
  const clearlyFits = largest(1 - STEP_MARGIN);
  return clearlyFits > current ? clearlyFits : current;
}
