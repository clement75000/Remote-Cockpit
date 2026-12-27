import type { GeoPoint } from '@remote-cockpit/domain';
import type { MapOrientationPreference } from '../../../shared/state/preferences-store';

/** Map orientation, as on a navigation display. Persisted as a preference. */
export type MapOrientation = MapOrientationPreference;

/** Map bearing for the orientation: track-up rotates the map so the track points up. */
export const mapBearing = (orientation: MapOrientation, track: number): number =>
  orientation === 'trackUp' ? track : 0;

/** Zoom when the map first centres on the aircraft: taxiway detail on the ground, terminal area in flight. */
export const FOLLOW_ZOOM_GROUND = 15.5;
export const FOLLOW_ZOOM_AIRBORNE = 11;
export const followZoom = (onGround: boolean): number =>
  onGround ? FOLLOW_ZOOM_GROUND : FOLLOW_ZOOM_AIRBORNE;

/**
 * Tilt limit of a 3D view, in degrees. Beyond it the horizon nears the screen and MapLibre loads
 * far more tiles.
 */
export const MAX_PITCH_3D = 60;

/**
 * One camera step of follow mode: over the aircraft, turned to the orientation. The tilt is left
 * out, so the map keeps the pilot's own; so is the zoom when `zoom` is `null`.
 */
export function followStep(
  to: { readonly position: GeoPoint; readonly bearing: number },
  zoom: number | null,
): {
  readonly center: [number, number];
  readonly bearing: number;
  readonly zoom?: number;
} {
  return {
    center: [to.position.lon, to.position.lat],
    bearing: to.bearing,
    ...(zoom === null ? {} : { zoom }),
  };
}

/**
 * Whether the camera follows the aircraft. Following stops as soon as the pilot pans or
 * rotates the map (they are looking at something), and resumes only on an explicit Recenter.
 */
export type FollowAction = { readonly type: 'userMoved' } | { readonly type: 'recenter' };

export function followReducer(_following: boolean, action: FollowAction): boolean {
  switch (action.type) {
    case 'userMoved':
      return false;
    case 'recenter':
      return true;
  }
}

/** One-touch zoom presets: the gate area, the taxi view (as followed on the ground), the runway. */
export const ZOOM_PRESETS = [
  { id: 'gate', label: 'GATE', name: 'Zoom to the gate area', zoom: 17.5 },
  { id: 'taxi', label: 'TAXI', name: 'Zoom to the taxi view', zoom: FOLLOW_ZOOM_GROUND },
  { id: 'runway', label: 'RWY', name: 'Zoom out to the whole runway', zoom: 14 },
] as const;

/** On the ground above this ground speed the GS readout turns amber (advisory). */
export const TAXI_FAST_GS_KT = 30;
export const taxiTooFast = (onGround: boolean, groundSpeed: number): boolean =>
  onGround && groundSpeed > TAXI_FAST_GS_KT;
