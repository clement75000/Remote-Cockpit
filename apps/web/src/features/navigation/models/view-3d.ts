import type { GeoPoint } from '@remote-cockpit/domain';
import { MAX_PITCH_3D } from './map-camera';
import { fromMercator, type MercatorPoint } from './mercator';

/** The three ways to look at the vertical path, one key each. */
export const VIEWS_3D = [
  { id: 'behind', label: 'BEHIND', name: 'Behind the aircraft' },
  { id: 'side', label: 'SIDE', name: 'Side view of the path' },
  { id: 'top', label: 'TOP', name: 'Top view' },
] as const;
export type View3d = (typeof VIEWS_3D)[number]['id'];

/**
 * Map bearing of a view for a track. BEHIND looks along the track; SIDE across it, with the
 * aircraft flying to the right as on the side view chart; TOP is the map from above, track up.
 */
export function viewBearing(view: View3d, track: number): number {
  switch (view) {
    case 'behind':
    case 'top':
      return track;
    case 'side':
      return track - 90;
  }
}

export const viewPitch = (view: View3d): number => (view === 'top' ? 0 : MAX_PITCH_3D);

/** Zoom when the view first centres on the aircraft: the next 30 NM or so of the path ahead. */
export const FOLLOW_ZOOM_3D = 10;

/** The aircraft's track means nothing below this ground speed: the view uses the heading. */
const TRACK_VALID_KT = 5;
export const viewTrack = (motion: {
  readonly track: number;
  readonly heading: number;
  readonly groundSpeed: number;
}): number => (motion.groundSpeed < TRACK_VALID_KT ? motion.heading : motion.track);

/** Share of the map the whole route may take, leaving room for its height and the controls. */
const ROUTE_SHARE = 0.6;
const TILE_SIZE_PX = 512;
const MAX_ROUTE_ZOOM = 12;

/** The whole route in view, looked at along its length, for when there is no aircraft to follow. */
export function routeView(
  points: readonly MercatorPoint[],
  size: { readonly width: number; readonly height: number },
): { readonly center: GeoPoint; readonly zoom: number; readonly track: number } | null {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [west, east] = [Math.min(...xs), Math.max(...xs)];
  const [north, south] = [Math.min(...ys), Math.max(...ys)];
  const extent = Math.max(Math.hypot(east - west, south - north), Number.EPSILON);
  const pixels = ROUTE_SHARE * Math.min(size.width, size.height);
  return {
    center: fromMercator({ x: (west + east) / 2, y: (north + south) / 2 }),
    zoom: Math.max(0, Math.min(MAX_ROUTE_ZOOM, Math.log2(pixels / (TILE_SIZE_PX * extent)))),
    track: (Math.atan2(last.x - first.x, first.y - last.y) * 180) / Math.PI,
  };
}
