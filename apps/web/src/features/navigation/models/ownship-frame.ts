import { motionSample, predictPosition, trackVectorEnd } from '@remote-cockpit/maps';
import type { Feet, GeoPoint } from '@remote-cockpit/domain';
import { mapBearing, type MapOrientation } from './map-camera';
import type { OwnshipFrame } from './map-redraw';

export interface MapSample {
  readonly position: GeoPoint;
  readonly heading: number;
  readonly track: number;
  readonly groundSpeed: number;
  readonly onGround: boolean;
  /** What the altimeter reads, as VNAV compares it with the path; `null` when unknown. */
  readonly altitudeFt: Feet | null;
  /** Client time (ms) the sample arrived: dead reckoning starts from here. */
  readonly receivedAt: number;
}

const TRACK_VECTOR_MINUTES = 1;

/** What the map shows of the own-ship at `now` (client ms), dead-reckoned from the last sample. */
export function ownshipFrame(
  sample: MapSample,
  view: { readonly orientation: MapOrientation; readonly follow: boolean },
  now: number,
): OwnshipFrame {
  const motion = motionSample(sample.position, sample.track, sample.groundSpeed);
  const position = predictPosition(motion, now - sample.receivedAt);
  return {
    position,
    vectorEnd: trackVectorEnd({ ...motion, position }, TRACK_VECTOR_MINUTES),
    heading: sample.heading,
    bearing: mapBearing(view.orientation, sample.track),
    follow: view.follow,
    altitudeFt: sample.altitudeFt,
  };
}
