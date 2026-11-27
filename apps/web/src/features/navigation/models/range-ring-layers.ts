import type { LayerSpecification } from 'maplibre-gl';
import {
  destinationPoint,
  nauticalMiles,
  nauticalMilesToMeters,
  type GeoPoint,
} from '@remote-cockpit/domain';
import type { BuiltTheme } from '@remote-cockpit/ui';
import { labelImage } from './airport-layers';

/**
 * Range rings around the own-ship, as on a navigation display: concentric circles every
 * `step` nautical miles, the step picked from the zoom so a few rings always fit the screen.
 * Each ring is labelled with its distance square to the left of the track, so the labels never
 * sit under the track vector (and line up on the left of the aircraft in track-up). Drawn by the frame loop (they move with the aircraft).
 */
export const RANGE_RING_SOURCE = 'range-rings';

/** "Nice" ring spacings, in NM: from the gate area to cruise. */
export const RANGE_RING_STEPS_NM = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 40, 80, 160] as const;
export const RANGE_RING_COUNT = 4;
const SEGMENTS = 96;
const EARTH_CIRCUMFERENCE_M = 40_075_016.686;
const TILE_SIZE_PX = 512;
const METERS_PER_NM = 1852;
/** Direction of the ring labels relative to the track: square to the left. */
const LABEL_TRACK_OFFSET_DEG = -90;

type Position = [number, number];

export interface RangeRingFeatureCollection {
  type: 'FeatureCollection';
  features: (
    | {
        type: 'Feature';
        properties: { kind: 'ring'; name: string };
        geometry: { type: 'LineString'; coordinates: Position[] };
      }
    | {
        type: 'Feature';
        properties: { kind: 'label'; name: string };
        geometry: { type: 'Point'; coordinates: Position };
      }
  )[];
}

export const emptyRangeRings = (): RangeRingFeatureCollection => ({
  type: 'FeatureCollection',
  features: [],
});

/**
 * Ring spacing (NM) for the view: the largest nice step whose `RANGE_RING_COUNT` rings still
 * fit within half the shorter side of the map.
 */
export function rangeRingStepNm(zoom: number, latitude: number, viewportPx: number): number {
  const metersPerPx =
    (EARTH_CIRCUMFERENCE_M * Math.cos((latitude * Math.PI) / 180)) / (TILE_SIZE_PX * 2 ** zoom);
  const visibleNm = (metersPerPx * viewportPx) / 2 / METERS_PER_NM;
  const target = visibleNm / RANGE_RING_COUNT;
  let step: number = RANGE_RING_STEPS_NM[0];
  for (const candidate of RANGE_RING_STEPS_NM) if (candidate <= target) step = candidate;
  return step;
}

const formatNm = (nm: number): string =>
  Number.isInteger(nm) ? String(nm) : nm.toFixed(2).replace(/0$/, '');

/** Ring and label features around `center`; labels sit left of the `track` (degrees true). */
export function rangeRingFeatures(
  center: GeoPoint | null,
  stepNm: number,
  track: number,
): RangeRingFeatureCollection {
  if (!center) return emptyRangeRings();
  const labelBearing = (track + LABEL_TRACK_OFFSET_DEG + 360) % 360;
  const features: RangeRingFeatureCollection['features'] = [];
  for (let ring = 1; ring <= RANGE_RING_COUNT; ring++) {
    const nm = stepNm * ring;
    const radius = nauticalMilesToMeters(nauticalMiles(nm));
    const coordinates: Position[] = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      const point = destinationPoint(center, (i * 360) / SEGMENTS, radius);
      coordinates.push([point.lon, point.lat]);
    }
    const name = ring === RANGE_RING_COUNT ? `${formatNm(nm)} NM` : formatNm(nm);
    const label = destinationPoint(center, labelBearing, radius);
    features.push(
      {
        type: 'Feature',
        properties: { kind: 'ring', name },
        geometry: { type: 'LineString', coordinates },
      },
      {
        type: 'Feature',
        properties: { kind: 'label', name },
        geometry: { type: 'Point', coordinates: [label.lon, label.lat] },
      },
    );
  }
  return { type: 'FeatureCollection', features };
}

/** Thin dashed neutral circles: a reference, never competing with the route or the traffic. */
export function rangeRingLayers(built: BuiltTheme): LayerSpecification[] {
  const { theme, definition } = built;
  return [
    {
      id: 'range-ring-line',
      type: 'line',
      source: RANGE_RING_SOURCE,
      filter: ['==', ['get', 'kind'], 'ring'],
      paint: {
        'line-color': theme.colorNeutralForeground3,
        'line-width': 1.25,
        'line-opacity': 0.8,
        'line-dasharray': [4, 3],
      },
    },
    {
      id: 'range-ring-label',
      type: 'symbol',
      source: RANGE_RING_SOURCE,
      filter: ['==', ['get', 'kind'], 'label'],
      layout: {
        'icon-image': labelImage('range', definition.id),
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    },
  ];
}
