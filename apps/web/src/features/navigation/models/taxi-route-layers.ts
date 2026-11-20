import type { LayerSpecification } from 'maplibre-gl';
import type { GeoPoint } from '@remote-cockpit/domain';
import type { TaxiRoute } from '@remote-cockpit/maps';
import type { BuiltTheme } from '@remote-cockpit/ui';
import { labelImage } from './airport-layers';

/**
 * Cleared taxi route on the map (FR-NAV-06): the route in managed magenta (the active route
 * colour of navigation displays) over a casing, the clearance limit as a red stop marker with
 * its label, and runway crossings in amber (cleared) or red (not cleared).
 */
export const TAXI_ROUTE_SOURCE = 'taxi-route';

type Position = [number, number];
type RouteProperties =
  { layer: 'route' } | { layer: 'limit'; name: string } | { layer: 'crossing'; cleared: boolean };

export interface TaxiRouteFeatureCollection {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    properties: RouteProperties;
    geometry:
      { type: 'Point'; coordinates: Position } | { type: 'LineString'; coordinates: Position[] };
  }[];
}

const lngLat = (p: GeoPoint): Position => [p.lon, p.lat];

export function taxiRouteFeatures(route: TaxiRoute | null): TaxiRouteFeatureCollection {
  if (!route) return { type: 'FeatureCollection', features: [] };
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { layer: 'route' },
        geometry: { type: 'LineString', coordinates: route.path.map(lngLat) },
      },
      ...route.runwayCrossings.map((crossing) => ({
        type: 'Feature' as const,
        properties: { layer: 'crossing' as const, cleared: crossing.cleared },
        geometry: { type: 'Point' as const, coordinates: lngLat(crossing.position) },
      })),
      {
        type: 'Feature',
        properties: { layer: 'limit', name: route.limit.label },
        geometry: { type: 'Point', coordinates: lngLat(route.limit.position) },
      },
    ],
  };
}

export function taxiRouteLayers(built: BuiltTheme): LayerSpecification[] {
  const { theme, definition } = built;
  const source = TAXI_ROUTE_SOURCE;
  return [
    {
      id: 'taxi-route-casing',
      type: 'line',
      source,
      filter: ['==', ['get', 'layer'], 'route'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': theme.colorNeutralBackground1, 'line-width': 9 },
    },
    {
      id: 'taxi-route',
      type: 'line',
      source,
      filter: ['==', ['get', 'layer'], 'route'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': theme.avManaged, 'line-width': 5 },
    },
    {
      id: 'taxi-crossing',
      type: 'circle',
      source,
      filter: ['==', ['get', 'layer'], 'crossing'],
      paint: {
        'circle-color': ['case', ['get', 'cleared'], theme.avCaution, theme.avWarning],
        'circle-radius': 6,
        'circle-stroke-color': theme.colorNeutralBackground1,
        'circle-stroke-width': 2,
      },
    },
    {
      id: 'taxi-limit',
      type: 'circle',
      source,
      filter: ['==', ['get', 'layer'], 'limit'],
      paint: {
        'circle-color': theme.avWarning,
        'circle-radius': 8,
        'circle-stroke-color': theme.colorNeutralBackground1,
        'circle-stroke-width': 2,
      },
    },
    {
      id: 'taxi-limit-label',
      type: 'symbol',
      source,
      filter: ['==', ['get', 'layer'], 'limit'],
      layout: {
        'icon-image': labelImage('runway', definition.id),
        'icon-offset': [0, -16],
        'icon-allow-overlap': true,
      },
    },
  ];
}
