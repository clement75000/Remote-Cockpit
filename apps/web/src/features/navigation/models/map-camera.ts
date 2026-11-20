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
