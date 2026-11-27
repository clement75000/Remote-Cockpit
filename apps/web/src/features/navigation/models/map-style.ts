import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import type { GeoPoint } from '@remote-cockpit/domain';
import type { MapTileSourceDto, NetworkCoverageDto } from '@remote-cockpit/shared';
import type { FlightPlan, TrafficTarget } from '@remote-cockpit/domain';
import type { Airport, TaxiRoute } from '@remote-cockpit/maps';
import type { BuiltTheme } from '@remote-cockpit/ui';
import { AIRPORT_SOURCE, airportFeatures, airportLayers } from './airport-layers';
import { ALL_LAYERS_VISIBLE, applyLayerVisibility, type MapLayerVisibility } from './map-layers';
import {
  FLIGHT_PLAN_SOURCE,
  flightPlanFeatures,
  flightPlanLayers,
  type ComputedProfileMarker,
} from './flight-plan-layers';
import { TAXI_ROUTE_SOURCE, taxiRouteFeatures, taxiRouteLayers } from './taxi-route-layers';
import { TRAFFIC_SOURCE, trafficFeatures, trafficLayers } from './traffic-layers';
import {
  RANGE_RING_SOURCE,
  emptyRangeRings,
  rangeRingLayers,
  type RangeRingFeatureCollection,
} from './range-ring-layers';
import { COVERAGE_SOURCE, coverageFeatures, coverageLayers } from './coverage-layers';

export const BASEMAP_SOURCE = 'basemap';
export const OWNSHIP_SOURCE = 'ownship';

/** Own-ship icon id. Includes the theme id so a theme change triggers a redraw in new colours. */
export const ownshipIconId = (themeId: string): string => `ownship-${themeId}`;

interface OwnshipProperties {
  kind: 'aircraft' | 'trackVector';
  heading: number;
}

type Position = [number, number];

/** Plain GeoJSON (mutable arrays, as MapLibre's `setData` expects). */
export interface OwnshipFeatureCollection {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    properties: OwnshipProperties;
    geometry:
      { type: 'Point'; coordinates: Position } | { type: 'LineString'; coordinates: Position[] };
  }[];
}

const lngLat = (point: GeoPoint): Position => [point.lon, point.lat];

/** GeoJSON for the own-ship symbol and its track vector (absent when stationary). */
export function ownshipFeatures(
  position: GeoPoint | null,
  heading: number,
  trackVectorEnd: GeoPoint | null,
): OwnshipFeatureCollection {
  if (!position) return { type: 'FeatureCollection', features: [] };
  const aircraft = {
    type: 'Feature' as const,
    properties: { kind: 'aircraft' as const, heading },
    geometry: { type: 'Point' as const, coordinates: lngLat(position) },
  };
  if (!trackVectorEnd) return { type: 'FeatureCollection', features: [aircraft] };
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { kind: 'trackVector', heading },
        geometry: { type: 'LineString', coordinates: [lngLat(position), lngLat(trackVectorEnd)] },
      },
      aircraft,
    ],
  };
}

/**
 * Complete MapLibre style for the moving map, derived from the server's tile sources and the
 * pilot's theme: every colour comes from the theme, and the base map is toned with the theme's
 * map tuning (ADR-0009). No glyphs or sprites are needed (labels and icons are drawn on a canvas),
 * so the map works with no style server.
 */
/** What the map shows besides the base map and the own-ship. */
export interface MapContent {
  readonly airport?: Airport | null;
  readonly route?: TaxiRoute | null;
  readonly flightPlan?: {
    readonly plan: FlightPlan;
    readonly activeLegIndex: number | null;
    /** Computed VNAV TOC/TOD/BOD (Phase 6, advisory). */
    readonly profileMarkers?: readonly ComputedProfileMarker[];
  } | null;
  /** Other aircraft, labelled relative to the own altitude. */
  readonly traffic?: {
    readonly targets: readonly TrafficTarget[];
    readonly ownAltitudeFt: number | null;
  } | null;
  /** Online ATC coverage (Phase 9); none when `null`. */
  readonly coverage?: NetworkCoverageDto | null;
  /** Layer filter; everything visible by default. */
  readonly visibility?: MapLayerVisibility;
  /**
   * What the own-ship source currently shows. MapLibre diffs a restyle against the live map, so a
   * style without it would erase the aircraft and its track vector until the next frame redraws
   * them: the symbol would flash on every restyle.
   */
  readonly ownship?: OwnshipFeatureCollection;
  /** What the range-ring source currently shows (drawn by the frame loop, like the own-ship). */
  readonly rangeRings?: RangeRingFeatureCollection;
}

export function buildMapStyle(
  sources: readonly MapTileSourceDto[],
  built: BuiltTheme,
  content: MapContent = {},
): StyleSpecification {
  const airport = content.airport ?? null;
  const route = content.route ?? null;
  const flightPlan = content.flightPlan ?? null;
  const { theme, map, definition } = built;
  const basemap = sources[0];
  const layers: LayerSpecification[] = [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': theme.colorNeutralBackground1 },
    },
  ];
  if (basemap) {
    layers.push({
      id: 'basemap',
      type: 'raster',
      source: BASEMAP_SOURCE,
      paint: {
        'raster-brightness-max': map.brightnessMax,
        'raster-saturation': map.saturation,
        'raster-contrast': map.contrast,
        'raster-fade-duration': 0,
      },
    });
  }
  // ATC coverage right above the base map: a faint background to everything else.
  layers.push(...coverageLayers(built));
  // The airport sits between the base map and the own-ship, which always stays on top.
  // Order: airport surfaces, the taxi route, airport labels (readable over the route), then the
  // route's limit marker.
  const airportStack = airportLayers(built, airport?.reference.lat ?? 0);
  const routeStack = taxiRouteLayers(built);
  const isRouteMarker = (layer: LayerSpecification) => layer.id.startsWith('taxi-limit');
  layers.push(
    // The flight plan is drawn under the airport: on the ground the taxi picture matters most.
    ...flightPlanLayers(built),
    ...airportStack.filter((l) => l.type !== 'symbol'),
    ...routeStack.filter((l) => !isRouteMarker(l)),
    ...airportStack.filter((l) => l.type === 'symbol'),
    ...routeStack.filter(isRouteMarker),
  );
  // Range rings over the map content, under the traffic and the own-ship.
  layers.push(...rangeRingLayers(built));
  // Traffic above the airport and routes, below the own-ship.
  layers.push(...trafficLayers(built));
  layers.push(
    {
      id: 'track-vector',
      type: 'line',
      source: OWNSHIP_SOURCE,
      filter: ['==', ['get', 'kind'], 'trackVector'],
      layout: { 'line-cap': 'round' },
      paint: { 'line-color': theme.avNormal, 'line-width': 3 },
    },
    {
      id: 'ownship',
      type: 'symbol',
      source: OWNSHIP_SOURCE,
      filter: ['==', ['get', 'kind'], 'aircraft'],
      layout: {
        'icon-image': ownshipIconId(definition.id),
        'icon-rotate': ['get', 'heading'],
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    },
  );

  return {
    version: 8,
    sources: {
      ...(basemap
        ? {
            [BASEMAP_SOURCE]: {
              type: 'raster' as const,
              tiles: [...basemap.tiles],
              tileSize: basemap.tileSize,
              minzoom: basemap.minZoom,
              maxzoom: basemap.maxZoom,
              attribution: basemap.attribution,
            },
          }
        : {}),
      // Airport data travels inside the style: a restyle (theme change) then keeps it, and a new
      // airport is applied by MapLibre's style diff as a plain data update.
      [AIRPORT_SOURCE]: {
        type: 'geojson',
        data: airportFeatures(airport),
        ...(airport ? { attribution: airport.source.attribution } : {}),
      },
      [TAXI_ROUTE_SOURCE]: { type: 'geojson', data: taxiRouteFeatures(route, airport) },
      [FLIGHT_PLAN_SOURCE]: {
        type: 'geojson',
        data: flightPlanFeatures(
          flightPlan?.plan ?? null,
          flightPlan?.activeLegIndex ?? null,
          flightPlan?.profileMarkers ?? [],
        ),
      },
      [COVERAGE_SOURCE]: { type: 'geojson', data: coverageFeatures(content.coverage ?? null) },
      [TRAFFIC_SOURCE]: {
        type: 'geojson',
        data: trafficFeatures(
          content.traffic?.targets ?? [],
          content.traffic?.ownAltitudeFt ?? null,
        ),
      },
      [RANGE_RING_SOURCE]: { type: 'geojson', data: content.rangeRings ?? emptyRangeRings() },
      [OWNSHIP_SOURCE]: {
        type: 'geojson',
        data: content.ownship ?? ownshipFeatures(null, 0, null),
      },
    },
    layers: applyLayerVisibility(layers, content.visibility ?? ALL_LAYERS_VISIBLE),
  };
}
