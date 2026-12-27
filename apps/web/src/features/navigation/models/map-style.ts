import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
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
import { reliefLayers, terrainStyle, type MapTerrain } from './terrain-layers';
import { COVERAGE_SOURCE, coverageFeatures, coverageLayers } from './coverage-layers';

export const BASEMAP_SOURCE = 'basemap';
/**
 * Complete MapLibre style for the moving map, derived from the server's tile sources and the
 * pilot's theme: every colour comes from the theme, and the base map is toned with the theme's
 * map tuning (ADR-0009). No glyphs or sprites are needed (labels and icons are drawn on a canvas),
 * so the map works with no style server.
 */
/**
 * What the map shows besides the base map. The own-ship, its track vector and the range rings are
 * not part of the style: MapView draws them over the map (`overlayPicture`).
 */
export interface MapContent {
  readonly airport?: Airport | null;
  readonly route?: TaxiRoute | null;
  readonly flightPlan?: {
    readonly plan: FlightPlan;
    readonly activeLegIndex: number | null;
    /** Computed VNAV TOC/TOD/BOD (Phase 6, advisory). */
    readonly profileMarkers?: readonly ComputedProfileMarker[];
    /** `false`: an overlay names the points instead of the map. */
    readonly idents?: boolean;
  } | null;
  /** Other aircraft, labelled relative to the own altitude. */
  readonly traffic?: {
    readonly targets: readonly TrafficTarget[];
    readonly ownAltitudeFt: number | null;
  } | null;
  /** Online ATC coverage (Phase 9); none when `null`. */
  readonly coverage?: NetworkCoverageDto | null;
  /** The ground in relief (3D view); flat when `null`. */
  readonly terrain?: MapTerrain | null;
  /** Layer filter; everything visible by default. */
  readonly visibility?: MapLayerVisibility;
}

export function buildMapStyle(
  sources: readonly MapTileSourceDto[],
  built: BuiltTheme,
  content: MapContent = {},
): StyleSpecification {
  const airport = content.airport ?? null;
  const route = content.route ?? null;
  const flightPlan = content.flightPlan ?? null;
  const { theme, map } = built;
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
  const ground = terrainStyle(content.terrain ?? null);
  if (ground.terrain) layers.push(...reliefLayers(built));
  // ATC coverage right above the base map: a faint background to everything else.
  layers.push(...coverageLayers(built));
  // The airport sits on the base map; the own-ship overlay always stays on top of everything.
  // Order: airport surfaces, the taxi route, airport labels (readable over the route), then the
  // route's limit marker.
  const airportStack = airportLayers(built, airport?.reference.lat ?? 0);
  const routeStack = taxiRouteLayers(built);
  const isRouteMarker = (layer: LayerSpecification) => layer.id.startsWith('taxi-limit');
  layers.push(
    // The flight plan is drawn under the airport: on the ground the taxi picture matters most.
    ...flightPlanLayers(built, flightPlan?.idents),
    ...airportStack.filter((l) => l.type !== 'symbol'),
    ...routeStack.filter((l) => !isRouteMarker(l)),
    ...airportStack.filter((l) => l.type === 'symbol'),
    ...routeStack.filter(isRouteMarker),
  );
  // Traffic above the airport and routes.
  layers.push(...trafficLayers(built));

  return {
    version: 8,
    ...ground,
    sources: {
      ...ground.sources,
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
    },
    layers: applyLayerVisibility(layers, content.visibility ?? ALL_LAYERS_VISIBLE),
  };
}
