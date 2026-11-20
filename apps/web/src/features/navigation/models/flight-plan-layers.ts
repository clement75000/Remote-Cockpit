import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';
import type { FlightPlan, GeoPoint } from '@remote-cockpit/domain';
import type { BuiltTheme } from '@remote-cockpit/ui';
import { labelImage } from './airport-layers';

/**
 * Flight plan on the moving map (FR-NAV-09), as on a navigation display: the route in the active
 * route colour (managed magenta), flown legs dimmed, the active leg emphasised, waypoint idents
 * labelled. Leg state is a feature property, so a sequencing step only changes data.
 */
export const FLIGHT_PLAN_SOURCE = 'flight-plan';

type Position = [number, number];
export type LegState = 'flown' | 'active' | 'ahead';

interface LegProperties {
  layer: 'leg';
  state: LegState;
}
interface WaypointProperties {
  layer: 'waypoint';
  name: string;
  state: LegState;
  airport: boolean;
}

export interface FlightPlanFeatureCollection {
  type: 'FeatureCollection';
  features: (
    | {
        type: 'Feature';
        properties: LegProperties;
        geometry: { type: 'LineString'; coordinates: Position[] };
      }
    | {
        type: 'Feature';
        properties: WaypointProperties;
        geometry: { type: 'Point'; coordinates: Position };
      }
  )[];
}

const lngLat = (p: GeoPoint): Position => [p.lon, p.lat];

const stateOf = (index: number, active: number | null): LegState =>
  active === null ? 'ahead' : index < active ? 'flown' : index === active ? 'active' : 'ahead';

export function flightPlanFeatures(
  plan: FlightPlan | null,
  activeLegIndex: number | null,
): FlightPlanFeatureCollection {
  const collection: FlightPlanFeatureCollection = { type: 'FeatureCollection', features: [] };
  if (!plan) return collection;
  let from = plan.origin.position;
  plan.legs.forEach((leg, index) => {
    const state = stateOf(index, activeLegIndex);
    collection.features.push({
      type: 'Feature',
      properties: { layer: 'leg', state },
      geometry: { type: 'LineString', coordinates: [lngLat(from), lngLat(leg.to.position)] },
    });
    from = leg.to.position;
  });
  // Waypoints after the legs, so labels draw above every line.
  plan.legs.forEach((leg, index) => {
    collection.features.push({
      type: 'Feature',
      properties: {
        layer: 'waypoint',
        name: leg.to.ident,
        state: stateOf(index, activeLegIndex),
        airport: leg.to.kind === 'airport',
      },
      geometry: { type: 'Point', coordinates: lngLat(leg.to.position) },
    });
  });
  return collection;
}

const is = (layer: 'leg' | 'waypoint'): ExpressionSpecification => ['==', ['get', 'layer'], layer];
const byState = <T extends number | string>(
  flown: T,
  active: T,
  ahead: T,
): ExpressionSpecification => ['match', ['get', 'state'], 'flown', flown, 'active', active, ahead];

export function flightPlanLayers(built: BuiltTheme): LayerSpecification[] {
  const { theme, definition } = built;
  const source = FLIGHT_PLAN_SOURCE;
  return [
    {
      id: 'flight-plan-leg',
      type: 'line',
      source,
      filter: is('leg'),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['match', ['get', 'state'], 'flown', theme.avNeutral, theme.avManaged],
        'line-width': byState(1.5, 4, 2.5),
        'line-opacity': byState(0.6, 1, 0.9),
      },
    },
    {
      id: 'flight-plan-waypoint',
      type: 'circle',
      source,
      filter: is('waypoint'),
      paint: {
        'circle-color': ['match', ['get', 'state'], 'flown', theme.avNeutral, theme.avManaged],
        'circle-radius': byState(3, 6, 4),
        'circle-stroke-color': theme.colorNeutralBackground1,
        'circle-stroke-width': 1.5,
      },
    },
    {
      id: 'flight-plan-label',
      type: 'symbol',
      source,
      filter: ['all', is('waypoint'), ['!=', ['get', 'state'], 'flown']],
      layout: {
        'icon-image': labelImage('waypoint', definition.id),
        'icon-offset': [0, -14],
        'icon-allow-overlap': false,
      },
    },
  ];
}
