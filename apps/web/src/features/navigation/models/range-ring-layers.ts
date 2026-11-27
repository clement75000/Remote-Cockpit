import {
  destinationPoint,
  nauticalMiles,
  nauticalMilesToMeters,
  type GeoPoint,
  type NauticalMiles,
} from '@remote-cockpit/domain';

/**
 * Range rings around the own-ship, as on a navigation display: concentric circles every
 * `step` nautical miles, the step picked from the zoom so a few rings always fit the screen.
 * Each ring is labelled with its distance on a fixed side of the screen (left, or right while the
 * track vector points left), so the labels do not swing round as the aircraft turns and the rings
 * do not move on every degree of turn. Drawn over the map with the own-ship (`overlayPicture`).
 */

/** "Nice" ring spacings, in NM: from the gate area to cruise. */
export const RANGE_RING_STEPS_NM = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 40, 80, 160] as const;
export const RANGE_RING_COUNT = 4;
const SEGMENTS = 96;
const EARTH_CIRCUMFERENCE_M = 40_075_016.686;
const TILE_SIZE_PX = 512;
const METERS_PER_NM = 1852;
/** The labels move to the right of the screen when the track points within this of the left. */
const LABEL_TRACK_CLEARANCE_DEG = 45;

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

const emptyRangeRings = (): RangeRingFeatureCollection => ({
  type: 'FeatureCollection',
  features: [],
});

/** Ground metres one screen pixel covers at `zoom` and `latitude` (Web Mercator, 512 px tiles). */
export function metersPerPixel(zoom: number, latitude: number): number {
  return (
    (EARTH_CIRCUMFERENCE_M * Math.cos((latitude * Math.PI) / 180)) / (TILE_SIZE_PX * 2 ** zoom)
  );
}

/**
 * Ring spacing for the view: the largest nice step whose `RANGE_RING_COUNT` rings still
 * fit within half the shorter side of the map.
 */
export function rangeRingStepNm(zoom: number, latitude: number, viewportPx: number): NauticalMiles {
  const visibleNm = (metersPerPixel(zoom, latitude) * viewportPx) / 2 / METERS_PER_NM;
  const target = visibleNm / RANGE_RING_COUNT;
  let step: number = RANGE_RING_STEPS_NM[0];
  for (const candidate of RANGE_RING_STEPS_NM) if (candidate <= target) step = candidate;
  return nauticalMiles(step);
}

/**
 * `lon` moved by whole turns to lie within 180° of `reference`: a ring crossing the antimeridian
 * then stays one continuous line instead of jumping from +180 to -180 across the whole map.
 */
const normalize = (deg: number): number => ((deg % 360) + 360) % 360;

/**
 * True bearing of the ring labels for a map rotated by `mapBearing`: screen left, so they stay put
 * while the aircraft turns, or screen right while the `track` vector points within 45° of the
 * left, so they never sit under it. Whole degrees.
 */
export function rangeRingLabelBearing(mapBearing: number, track: number): number {
  const left = normalize(Math.round(mapBearing) - 90);
  const offTrack = Math.abs(((normalize(track - left) + 180) % 360) - 180);
  return offTrack < LABEL_TRACK_CLEARANCE_DEG ? normalize(left + 180) : left;
}

const unwrapLon = (lon: number, reference: number): number =>
  lon + 360 * Math.round((reference - lon) / 360);

const formatNm = (nm: number): string =>
  Number.isInteger(nm) ? String(nm) : nm.toFixed(2).replace(/0$/, '');

/** Ring and label features around `center`; labels sit at `labelBearing` (degrees true). */
export function rangeRingFeatures(
  center: GeoPoint | null,
  stepNm: NauticalMiles,
  labelBearing: number,
): RangeRingFeatureCollection {
  if (!center) return emptyRangeRings();
  const features: RangeRingFeatureCollection['features'] = [];
  for (let ring = 1; ring <= RANGE_RING_COUNT; ring++) {
    const nm = nauticalMiles(stepNm * ring);
    const radius = nauticalMilesToMeters(nm);
    const coordinates: Position[] = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      const point = destinationPoint(center, (i * 360) / SEGMENTS, radius);
      coordinates.push([unwrapLon(point.lon, center.lon), point.lat]);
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
        geometry: { type: 'Point', coordinates: [unwrapLon(label.lon, center.lon), label.lat] },
      },
    );
  }
  return { type: 'FeatureCollection', features };
}
