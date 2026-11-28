import type { GeoPoint } from '@remote-cockpit/domain';
import type { MapLayerVisibility } from './map-layers';
import type { Project } from './map-redraw';
import { rangeRingFeatures, rangeRingLabelBearing, rangeRingStepNm } from './range-ring-layers';

/**
 * What the own-ship overlay shows, in screen pixels (pure; MapView supplies the projection).
 *
 * The own-ship, its track vector and the range rings move with the aircraft. Drawn as MapLibre
 * GeoJSON sources, every move re-tiled them in MapLibre's workers, laid their symbols out again
 * and cost one more WebGL repaint: about half the map's CPU time, which a browser on the
 * simulator PC takes from MSFS. Drawn in screen space over the map, a move costs a few hundred
 * projected points on a 2D canvas, and while the map follows the aircraft they barely move at all.
 */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export interface OverlayRing {
  readonly points: readonly ScreenPoint[];
  readonly label: { readonly text: string; readonly at: ScreenPoint } | null;
}

export interface OverlayPicture {
  /** Range rings, innermost first; empty when hidden or with no aircraft. */
  readonly rings: readonly OverlayRing[];
  /** Track vector from the aircraft to its position in one minute; `null` when not shown. */
  readonly vector: readonly [ScreenPoint, ScreenPoint] | null;
  /** The aircraft symbol, rotated clockwise on screen by `rotationDeg`. */
  readonly aircraft: { readonly at: ScreenPoint; readonly rotationDeg: number } | null;
}

export interface OverlayInput {
  readonly aircraft: {
    readonly position: GeoPoint;
    readonly vectorEnd: GeoPoint | null;
    readonly heading: number;
    readonly track: number;
  } | null;
  readonly mapBearing: number;
  readonly zoom: number;
  /** Shorter side of the map, in CSS pixels (sizes the ring step). */
  readonly viewportPx: number;
  readonly visibility: Pick<MapLayerVisibility, 'rangeRings' | 'trackVector'>;
}

export const EMPTY_OVERLAY: OverlayPicture = { rings: [], vector: null, aircraft: null };

function rings(project: Project, input: OverlayInput, center: GeoPoint): OverlayRing[] {
  if (!input.visibility.rangeRings) return [];
  const step = rangeRingStepNm(input.zoom, center.lat, input.viewportPx);
  const labelBearing = rangeRingLabelBearing(input.mapBearing, input.aircraft?.track ?? 0);
  const { features } = rangeRingFeatures(center, step, labelBearing);
  const result: OverlayRing[] = [];
  for (const feature of features) {
    if (feature.geometry.type === 'LineString') {
      const points = feature.geometry.coordinates.map(([lon, lat]) => project({ lat, lon }));
      result.push({ points, label: null });
      continue;
    }
    // Each ring's label follows its ring in the feature list.
    const [lon, lat] = feature.geometry.coordinates;
    const ring = result.at(-1);
    if (ring)
      result[result.length - 1] = {
        ...ring,
        label: { text: feature.properties.name, at: project({ lat, lon }) },
      };
  }
  return result;
}

/** The overlay for `input` under the current camera. */
export function overlayPicture(project: Project, input: OverlayInput): OverlayPicture {
  const { aircraft } = input;
  if (!aircraft) return EMPTY_OVERLAY;
  const at = project(aircraft.position);
  return {
    rings: rings(project, input, aircraft.position),
    vector:
      input.visibility.trackVector && aircraft.vectorEnd ? [at, project(aircraft.vectorEnd)] : null,
    // The symbol keeps its true heading on a rotated map (MapLibre's map rotation alignment).
    aircraft: { at, rotationDeg: aircraft.heading - input.mapBearing },
  };
}
