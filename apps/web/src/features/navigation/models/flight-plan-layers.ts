import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';
import { routeStart, type FlightPlan, type GeoPoint } from '@remote-cockpit/domain';
import type { BuiltTheme } from '@remote-cockpit/ui';
import { labelImage } from './airport-layers';
import { isVectorLeg } from './flight-plan-format';

/**
 * Flight plan on the moving map (FR-NAV-09), as on a navigation display: the route in the active
 * route colour (managed magenta), flown legs dimmed, the active leg emphasised, waypoint idents
 * labelled. Leg state is a feature property, so a sequencing step only changes data.
 */
export const FLIGHT_PLAN_SOURCE = 'flight-plan';

type Position = [number, number];
export type LegState = 'flown' | 'active' | 'ahead' | 'missed';

interface LegProperties {
  layer: 'leg';
  state: LegState;
}
interface WaypointProperties {
  layer: 'waypoint' | 'marker';
  name: string;
  state: LegState;
  airport: boolean;
  /** Marker computed by the app's VNAV (advisory), not given by the plan source. */
  computed: boolean;
}

/** A TOC/TOD/BOD computed by VNAV (Phase 6), drawn in the advisory colour. */
export interface ComputedProfileMarker {
  readonly kind: 'toc' | 'tod' | 'bod';
  readonly position: GeoPoint;
}

const COMPUTED_LABEL = { toc: 'T/C ADV', tod: 'T/D ADV', bod: 'BOD ADV' } as const;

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

const stateOf = (plan: FlightPlan, index: number, active: number | null): LegState => {
  if (plan.legs[index]?.segment === 'missedApproach') return 'missed';
  if (active === null) return 'ahead';
  return index < active ? 'flown' : index === active ? 'active' : 'ahead';
};

export function flightPlanFeatures(
  plan: FlightPlan | null,
  activeLegIndex: number | null,
  computedMarkers: readonly ComputedProfileMarker[] = [],
): FlightPlanFeatureCollection {
  const collection: FlightPlanFeatureCollection = { type: 'FeatureCollection', features: [] };
  if (!plan) return collection;
  let from = routeStart(plan.origin);
  plan.legs.forEach((leg, index) => {
    // No line across a discontinuity, nor for a vector leg (it has no defined end).
    const broken = plan.legs[index - 1]?.discontinuityAfter === true;
    if (!broken && !isVectorLeg(leg.legType))
      collection.features.push({
        type: 'Feature',
        properties: { layer: 'leg', state: stateOf(plan, index, activeLegIndex) },
        geometry: { type: 'LineString', coordinates: [lngLat(from), lngLat(leg.to.position)] },
      });
    from = leg.to.position;
  });
  // Waypoints after the legs, so labels draw above every line.
  plan.legs.forEach((leg, index) => {
    if (isVectorLeg(leg.legType)) return;
    collection.features.push({
      type: 'Feature',
      properties: {
        layer: 'waypoint',
        name: leg.to.ident,
        state: stateOf(plan, index, activeLegIndex),
        airport: leg.to.kind === 'airport',
        computed: false,
      },
      geometry: { type: 'Point', coordinates: lngLat(leg.to.position) },
    });
  });
  // FMS vertical profile points (T/C, T/D), as on the navigation display.
  for (const marker of plan.markers)
    collection.features.push({
      type: 'Feature',
      properties: {
        layer: 'marker',
        name: marker.kind === 'toc' ? 'T/C' : 'T/D',
        state: 'ahead',
        airport: false,
        computed: false,
      },
      geometry: { type: 'Point', coordinates: lngLat(marker.position) },
    });
  // The app's own VNAV markers, labelled advisory.
  for (const marker of computedMarkers)
    collection.features.push({
      type: 'Feature',
      properties: {
        layer: 'marker',
        name: COMPUTED_LABEL[marker.kind],
        state: 'ahead',
        airport: false,
        computed: true,
      },
      geometry: { type: 'Point', coordinates: lngLat(marker.position) },
    });
  return collection;
}

const is = (layer: 'leg' | 'waypoint' | 'marker'): ExpressionSpecification => [
  '==',
  ['get', 'layer'],
  layer,
];
const notMissed: ExpressionSpecification = ['!=', ['get', 'state'], 'missed'];
const byState = <T extends number | string>(
  flown: T,
  active: T,
  ahead: T,
): ExpressionSpecification => ['match', ['get', 'state'], 'flown', flown, 'active', active, ahead];

/** `idents: false` leaves the names of the points to the caller's own overlay (3D view). */
export function flightPlanLayers(built: BuiltTheme, idents = true): LayerSpecification[] {
  const { theme, definition } = built;
  const source = FLIGHT_PLAN_SOURCE;
  return [
    {
      id: 'flight-plan-missed',
      type: 'line',
      source,
      filter: ['all', is('leg'), ['==', ['get', 'state'], 'missed']],
      layout: { 'line-cap': 'round' },
      paint: { 'line-color': theme.avNeutral, 'line-width': 1.5, 'line-dasharray': [3, 3] },
    },
    {
      id: 'flight-plan-leg',
      type: 'line',
      source,
      filter: ['all', is('leg'), notMissed],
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
      filter: ['all', is('waypoint'), ['!=', ['get', 'state'], 'flown'], notMissed],
      layout: {
        visibility: idents ? 'visible' : 'none',
        'icon-image': labelImage('waypoint', definition.id),
        'icon-offset': [0, -14],
        'icon-allow-overlap': false,
      },
    },
    {
      id: 'flight-plan-marker',
      type: 'circle',
      source,
      filter: is('marker'),
      paint: {
        'circle-color': theme.colorNeutralBackground1,
        'circle-radius': 5,
        'circle-stroke-color': ['case', ['get', 'computed'], theme.avAdvisory, theme.avManaged],
        'circle-stroke-width': 2,
      },
    },
    {
      id: 'flight-plan-marker-label',
      type: 'symbol',
      source,
      filter: is('marker'),
      layout: {
        visibility: idents ? 'visible' : 'none',
        'icon-image': labelImage('waypoint', definition.id),
        'icon-offset': [0, 14],
        'icon-allow-overlap': true,
      },
    },
  ];
}
