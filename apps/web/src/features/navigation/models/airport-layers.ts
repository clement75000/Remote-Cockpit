import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';
import type { GeoPoint } from '@remote-cockpit/domain';
import type { Airport } from '@remote-cockpit/maps';
import type { BuiltTheme } from '@remote-cockpit/ui';

/**
 * Airport diagram layers (FR-NAV-03), drawn on the moving map in theme colours. Charting
 * conventions: runways are the strongest feature, taxiways carry yellow centrelines (ICAO
 * Annex 14), runway-holding points are red, taxiway labels look like taxiway location signs.
 */
export const AIRPORT_SOURCE = 'airport';
/** Below this zoom the airport is a few pixels wide: not drawn. */
export const AIRPORT_MIN_ZOOM = 11;

type Position = [number, number];
type AirportFeatureProperties =
  | { layer: 'apron' | 'terminal' }
  | { layer: 'taxiway'; kind: 'taxiway' | 'taxilane'; name: string; widthM: number }
  | { layer: 'runway'; name: string; widthM: number }
  | { layer: 'runwayEnd' | 'hold' | 'stand'; name: string };

export interface AirportFeatureCollection {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    properties: AirportFeatureProperties;
    geometry:
      | { type: 'Point'; coordinates: Position }
      | { type: 'LineString'; coordinates: Position[] }
      | { type: 'Polygon'; coordinates: Position[][] };
  }[];
}

const lngLat = (p: GeoPoint): Position => [p.lon, p.lat];
const line = (points: readonly GeoPoint[]): Position[] => points.map(lngLat);

export function airportFeatures(airport: Airport | null): AirportFeatureCollection {
  const collection: AirportFeatureCollection = { type: 'FeatureCollection', features: [] };
  if (!airport) return collection;
  const { features } = collection;
  for (const area of airport.areas) {
    const ring = line(area.outline);
    features.push({
      type: 'Feature',
      properties: { layer: area.kind },
      geometry: { type: 'Polygon', coordinates: [ring] },
    });
  }
  for (const taxiway of airport.taxiways) {
    features.push({
      type: 'Feature',
      properties: {
        layer: 'taxiway',
        kind: taxiway.kind,
        name: taxiway.name ?? '',
        widthM: taxiway.widthM,
      },
      geometry: { type: 'LineString', coordinates: line(taxiway.centerline) },
    });
  }
  for (const runway of airport.runways) {
    features.push({
      type: 'Feature',
      properties: { layer: 'runway', name: runway.name, widthM: runway.widthM },
      geometry: { type: 'LineString', coordinates: line(runway.centerline) },
    });
    for (const end of runway.ends) {
      features.push({
        type: 'Feature',
        properties: { layer: 'runwayEnd', name: end.designator },
        geometry: { type: 'Point', coordinates: lngLat(end.threshold) },
      });
    }
  }
  for (const hold of airport.holdingPoints) {
    features.push({
      type: 'Feature',
      properties: { layer: 'hold', name: hold.name ?? '' },
      geometry: { type: 'Point', coordinates: lngLat(hold.position) },
    });
  }
  for (const stand of airport.stands) {
    features.push({
      type: 'Feature',
      properties: { layer: 'stand', name: stand.name ?? '' },
      geometry: { type: 'Point', coordinates: lngLat(stand.position) },
    });
  }
  return collection;
}

export type LabelStyle =
  'taxiway' | 'runway' | 'hold' | 'stand' | 'waypoint' | 'traffic' | 'coverage' | 'range';
const LABEL_STYLES: readonly LabelStyle[] = [
  'taxiway',
  'runway',
  'hold',
  'stand',
  'waypoint',
  'traffic',
  'coverage',
  'range',
];
const LABEL_PREFIX = 'label|';

/**
 * Labels are canvas-drawn images, not text: the map then needs no glyph server and works
 * offline. The id embeds the theme, so a theme change re-draws them in the new colours.
 */
export const labelImageId = (style: LabelStyle, themeId: string, text: string): string =>
  `${LABEL_PREFIX}${style}|${themeId}|${text}`;

export function parseLabelImageId(id: string): { style: LabelStyle; text: string } | null {
  if (!id.startsWith(LABEL_PREFIX)) return null;
  const [style, , ...text] = id.slice(LABEL_PREFIX.length).split('|');
  const known = LABEL_STYLES.find((s) => s === style);
  return known ? { style: known, text: text.join('|') } : null;
}

/** `icon-image` expression for a label drawn from the feature's `name` property. */
export const labelImage = (style: LabelStyle, themeId: string): ExpressionSpecification => [
  'concat',
  `${LABEL_PREFIX}${style}|${themeId}|`,
  ['get', 'name'],
];

const EARTH_CIRCUMFERENCE_M = 40_075_016.686;
const TILE_SIZE_PX = 512;

/**
 * Line width that keeps a feature at its real width in metres at every zoom (Web Mercator
 * scale at the airport's latitude), so a 45 m runway looks 45 m wide.
 */
export function metresWide(latitude: number): ExpressionSpecification {
  const pxPerMetreAtZ0 =
    TILE_SIZE_PX / (EARTH_CIRCUMFERENCE_M * Math.cos((latitude * Math.PI) / 180));
  return [
    'interpolate',
    ['exponential', 2],
    ['zoom'],
    10,
    ['*', ['get', 'widthM'], pxPerMetreAtZ0 * 2 ** 10],
    22,
    ['*', ['get', 'widthM'], pxPerMetreAtZ0 * 2 ** 22],
  ];
}

const isLayer = (layer: AirportFeatureProperties['layer']): ExpressionSpecification => [
  '==',
  ['get', 'layer'],
  layer,
];
const hasName: ExpressionSpecification = ['!=', ['get', 'name'], ''];

export function airportLayers(built: BuiltTheme, latitude: number): LayerSpecification[] {
  const { theme, definition } = built;
  const width = metresWide(latitude);
  const base = { source: AIRPORT_SOURCE, minzoom: AIRPORT_MIN_ZOOM } as const;
  return [
    {
      ...base,
      id: 'airport-apron',
      type: 'fill',
      filter: isLayer('apron'),
      paint: {
        'fill-color': theme.colorNeutralBackground3,
        'fill-outline-color': theme.colorNeutralStroke2,
        'fill-opacity': 0.9,
      },
    },
    {
      ...base,
      id: 'airport-terminal',
      type: 'fill',
      filter: isLayer('terminal'),
      paint: {
        'fill-color': theme.colorNeutralBackground5,
        'fill-outline-color': theme.colorNeutralStroke1,
      },
    },
    {
      ...base,
      id: 'airport-taxiway-surface',
      type: 'line',
      filter: isLayer('taxiway'),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      // Opaque, so overlapping taxiway segments do not darken where they join.
      paint: { 'line-color': theme.colorNeutralStroke1, 'line-width': width },
    },
    {
      ...base,
      id: 'airport-runway',
      type: 'line',
      filter: isLayer('runway'),
      layout: { 'line-cap': 'butt' },
      paint: { 'line-color': theme.colorNeutralForeground2, 'line-width': width },
    },
    {
      ...base,
      id: 'airport-runway-centerline',
      type: 'line',
      minzoom: 14,
      filter: isLayer('runway'),
      paint: {
        'line-color': theme.colorNeutralBackground1,
        'line-width': 1.5,
        'line-dasharray': [4, 4],
      },
    },
    {
      ...base,
      id: 'airport-taxiway-centerline',
      type: 'line',
      minzoom: 13,
      filter: isLayer('taxiway'),
      layout: { 'line-join': 'round' },
      paint: { 'line-color': theme.avTaxiway, 'line-width': 1.5 },
    },
    {
      ...base,
      id: 'airport-stand',
      type: 'circle',
      minzoom: 15,
      filter: isLayer('stand'),
      paint: {
        'circle-color': theme.colorNeutralForeground3,
        'circle-radius': 2.5,
      },
    },
    {
      ...base,
      id: 'airport-hold',
      type: 'circle',
      minzoom: 13,
      filter: isLayer('hold'),
      paint: {
        'circle-color': theme.avWarning,
        'circle-radius': 4,
        'circle-stroke-color': theme.colorNeutralBackground1,
        'circle-stroke-width': 1.5,
      },
    },
    {
      ...base,
      id: 'airport-taxiway-label',
      type: 'symbol',
      minzoom: 14,
      filter: ['all', isLayer('taxiway'), ['==', ['get', 'kind'], 'taxiway'], hasName],
      layout: {
        'icon-image': labelImage('taxiway', definition.id),
        'symbol-placement': 'line',
        'symbol-spacing': 300,
        'icon-rotation-alignment': 'viewport',
      },
    },
    {
      ...base,
      id: 'airport-stand-label',
      type: 'symbol',
      minzoom: 16,
      filter: ['all', isLayer('stand'), hasName],
      layout: { 'icon-image': labelImage('stand', definition.id), 'icon-offset': [0, -10] },
    },
    {
      ...base,
      id: 'airport-hold-label',
      type: 'symbol',
      minzoom: 15,
      filter: ['all', isLayer('hold'), hasName],
      layout: { 'icon-image': labelImage('hold', definition.id), 'icon-offset': [0, -12] },
    },
    {
      ...base,
      id: 'airport-runway-label',
      type: 'symbol',
      filter: isLayer('runwayEnd'),
      layout: {
        'icon-image': labelImage('runway', definition.id),
        'icon-allow-overlap': true,
      },
    },
  ];
}
