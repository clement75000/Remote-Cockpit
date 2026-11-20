import {
  destinationPoint,
  knots,
  nauticalMiles,
  nauticalMilesToMeters,
  type GeoPoint,
  type Knots,
} from '@remote-cockpit/domain';

/** Upper bound for dead reckoning: beyond this a sample is considered stale, not extrapolated. */
export const MAX_EXTRAPOLATION_MS = 1_000;

export interface MotionSample {
  readonly position: GeoPoint;
  /** Degrees true. */
  readonly track: number;
  readonly groundSpeed: Knots;
}

const distanceAt = (groundSpeed: Knots, elapsedMs: number) =>
  nauticalMilesToMeters(nauticalMiles((groundSpeed * elapsedMs) / 3_600_000));

/**
 * Dead-reckons the position `elapsedMs` after the sample, along its track at its ground speed.
 * Lets a 5 Hz telemetry stream animate smoothly at display frame rate. Extrapolation is capped
 * at `MAX_EXTRAPOLATION_MS` so a frozen stream never drifts the symbol away from reality.
 */
export function predictPosition(sample: MotionSample, elapsedMs: number): GeoPoint {
  const clamped = Math.min(Math.max(0, elapsedMs), MAX_EXTRAPOLATION_MS);
  if (clamped === 0 || sample.groundSpeed <= 0) return sample.position;
  return destinationPoint(sample.position, sample.track, distanceAt(sample.groundSpeed, clamped));
}

/** Below this ground speed the track is meaningless (parked aircraft): no vector is drawn. */
export const TRACK_VECTOR_MIN_GS_KT = 2;

/**
 * End point of the track vector: where the aircraft will be after `minutes` on the current
 * track and ground speed, as on a navigation display. `null` when stationary.
 */
export function trackVectorEnd(sample: MotionSample, minutes: number): GeoPoint | null {
  if (sample.groundSpeed < TRACK_VECTOR_MIN_GS_KT) return null;
  return destinationPoint(
    sample.position,
    sample.track,
    distanceAt(sample.groundSpeed, minutes * 60_000),
  );
}

export const motionSample = (
  position: GeoPoint,
  track: number,
  groundSpeedKt: number,
): MotionSample => ({
  position,
  track,
  groundSpeed: knots(Math.max(0, groundSpeedKt)),
});
