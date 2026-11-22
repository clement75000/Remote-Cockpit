import type { LayerSpecification } from 'maplibre-gl';
import type { GeoPoint } from '@remote-cockpit/domain';
import type { Airport, TaxiRoute } from '@remote-cockpit/maps';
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
  | { layer: 'route' }
  | { layer: 'limit'; name: string }
  | { layer: 'crossing'; cleared: boolean }
  | { layer: 'assignedRunway'; runway: string };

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

/**
 * The runway of the clearance limit (HOLD SHORT 26R): drawn along its centreline in cyan, so the
 * pilot sees which runway the clearance is about (docs/architecture/17 §8.4.1).
 */
export function assignedRunway(
  route: TaxiRoute,
  airport: Airport | null,
): { readonly runway: string; readonly centerline: readonly GeoPoint[] } | null {
  const hold = route.instruction.holdShort;
  if (hold?.kind !== 'runway' || !airport) return null;
  const runway = airport.runways.find((candidate) =>
    candidate.name.split('/').some((end) => end.trim() === hold.runway),
  );
  return runway ? { runway: hold.runway, centerline: runway.centerline } : null;
}

export function taxiRouteFeatures(
  route: TaxiRoute | null,
  airport: Airport | null = null,
): TaxiRouteFeatureCollection {
  if (!route) return { type: 'FeatureCollection', features: [] };
  const assigned = assignedRunway(route, airport);
  return {
    type: 'FeatureCollection',
    features: [
      ...(assigned
        ? [
            {
              type: 'Feature' as const,
              properties: { layer: 'assignedRunway' as const, runway: assigned.runway },
              geometry: {
                type: 'LineString' as const,
                coordinates: assigned.centerline.map(lngLat),
              },
            },
          ]
        : []),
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
      id: 'taxi-assigned-runway',
      type: 'line',
      source,
      filter: ['==', ['get', 'layer'], 'assignedRunway'],
      layout: { 'line-cap': 'butt' },
      paint: { 'line-color': theme.avSelected, 'line-width': 4, 'line-dasharray': [3, 2] },
    },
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
