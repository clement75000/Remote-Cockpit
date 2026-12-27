import type { Meters } from '@remote-cockpit/domain';
import { nearestCopy, type MercatorPoint } from './mercator';
import type { ScreenPoint } from './ownship-overlay';

/**
 * From a place and an altitude to a pixel, with the matrix the map last drew with (pure). The map's
 * own `project` knows only the ground.
 */
export interface SceneFrame {
  /** MapLibre's Mercator to clip space matrix, column by column, in 64-bit floats. */
  readonly matrix: ArrayLike<number>;
  /** Mercator height of one metre of altitude, the vertical exaggeration included. */
  readonly zPerMeter: number;
  /** Where the camera looks: picks the copy of the world to draw in. */
  readonly centerX: number;
  /** Mercator units in one pixel where the camera looks. */
  readonly pixel: number;
  /** Size of the map, in CSS pixels. */
  readonly width: number;
  readonly height: number;
}

export interface ScenePoint extends MercatorPoint {
  readonly altitude: Meters;
}

type Clip = readonly [x: number, y: number, w: number];

/** Nearer to the camera than this (in pixels, MapLibre's `w`) a point has no place on screen. */
const NEAR = 1;
/** MapLibre's camera is this many map heights from what it looks at. */
const CAMERA_DISTANCE_IN_HEIGHTS = 1.5;

/**
 * `matrix` with the origin and the height scale of a mesh folded in, in 64-bit floats, so the
 * shader's 32-bit ones only ever see small numbers.
 */
export function meshMatrix(
  matrix: ArrayLike<number>,
  origin: MercatorPoint,
  zPerMeter: number,
): Float32Array<ArrayBuffer> {
  const m = (i: number) => matrix[i] ?? 0;
  const out = new Float32Array(16);
  for (let row = 0; row < 4; row += 1) {
    out[row] = m(row);
    out[4 + row] = m(4 + row);
    out[8 + row] = m(8 + row) * zPerMeter;
    out[12 + row] = m(row) * origin.x + m(4 + row) * origin.y + m(12 + row);
  }
  return out;
}

function toClip(frame: SceneFrame, p: ScenePoint): Clip {
  const m = (i: number) => frame.matrix[i] ?? 0;
  const x = nearestCopy(p.x, frame.centerX);
  const z = p.altitude * frame.zPerMeter;
  const row = (i: number) => m(i) * x + m(4 + i) * p.y + m(8 + i) * z + m(12 + i);
  return [row(0), row(1), row(3)];
}

const toScreen = (frame: SceneFrame, [x, y, w]: Clip): ScreenPoint => ({
  x: ((x / w + 1) / 2) * frame.width,
  y: ((1 - y / w) / 2) * frame.height,
});

/** Where a point is on screen; `null` behind the camera. */
export function projectPoint(frame: SceneFrame, p: ScenePoint): ScreenPoint | null {
  const clip = toClip(frame, p);
  return clip[2] < NEAR ? null : toScreen(frame, clip);
}

/** A line on screen, cut where it passes behind the camera; `null` when all of it is behind. */
export function projectSegment(
  frame: SceneFrame,
  a: ScenePoint,
  b: ScenePoint,
): readonly [ScreenPoint, ScreenPoint] | null {
  const ca = toClip(frame, a);
  const cb = toClip(frame, b);
  if (ca[2] < NEAR && cb[2] < NEAR) return null;
  const cut = (behind: Clip, ahead: Clip): Clip => {
    if (behind[2] >= NEAR) return behind;
    const t = (NEAR - behind[2]) / (ahead[2] - behind[2]);
    const mix = (i: 0 | 1) => behind[i] + (ahead[i] - behind[i]) * t;
    return [mix(0), mix(1), NEAR];
  };
  return [toScreen(frame, cut(ca, cb)), toScreen(frame, cut(cb, ca))];
}

/** Mercator units in one pixel at a point: distant things need more to look the same size. */
export const pixelAt = (frame: SceneFrame, p: ScenePoint): number =>
  (frame.pixel * Math.max(NEAR, toClip(frame, p)[2])) / (CAMERA_DISTANCE_IN_HEIGHTS * frame.height);
