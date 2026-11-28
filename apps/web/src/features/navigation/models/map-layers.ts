import type { LayerSpecification } from 'maplibre-gl';

/**
 * Map layer filter: groups of map layers the pilot can show or hide (a cluttered map costs
 * attention). The own-ship symbol is never hidden. The track vector and range rings are drawn over
 * the map rather than as style layers (`overlayPicture` reads their switches).
 */
export const MAP_LAYER_GROUPS = [
  { id: 'basemap', label: 'Base map' },
  { id: 'airport', label: 'Airport diagram' },
  { id: 'airportLabels', label: 'Airport labels' },
  { id: 'flightPlan', label: 'Flight plan' },
  { id: 'taxiRoute', label: 'Taxi route' },
  { id: 'traffic', label: 'Traffic' },
  { id: 'networkTraffic', label: 'VATSIM traffic' },
  { id: 'atcCoverage', label: 'ATC coverage' },
  { id: 'trackVector', label: 'Track vector' },
  { id: 'rangeRings', label: 'Range rings' },
] as const;

export type MapLayerGroup = (typeof MAP_LAYER_GROUPS)[number]['id'];
export type MapLayerVisibility = Readonly<Record<MapLayerGroup, boolean>>;

export const ALL_LAYERS_VISIBLE: MapLayerVisibility = {
  basemap: true,
  airport: true,
  airportLabels: true,
  flightPlan: true,
  taxiRoute: true,
  traffic: true,
  networkTraffic: true,
  atcCoverage: true,
  trackVector: true,
  rangeRings: true,
};

export const isMapLayerGroup = (value: string): value is MapLayerGroup =>
  MAP_LAYER_GROUPS.some((group) => group.id === value);

/**
 * The group a style layer belongs to, by its id; `null` for layers that are always shown. VATSIM
 * traffic shares the traffic layers: it is filtered out of the data instead (see `useMovingMap`).
 */
export function layerGroupOf(layerId: string): MapLayerGroup | null {
  if (layerId === 'basemap') return 'basemap';
  if (layerId.startsWith('airport-'))
    return layerId.endsWith('-label') ? 'airportLabels' : 'airport';
  if (layerId.startsWith('taxi-')) return 'taxiRoute';
  if (layerId.startsWith('flight-plan-')) return 'flightPlan';
  if (layerId.startsWith('traffic-')) return 'traffic';
  if (layerId.startsWith('coverage-')) return 'atcCoverage';
  return null;
}

/** Hides the layers of the groups switched off (layout `visibility`, so sources stay loaded). */
export function applyLayerVisibility(
  layers: readonly LayerSpecification[],
  visibility: MapLayerVisibility,
): LayerSpecification[] {
  return layers.map((layer) => {
    const group = layerGroupOf(layer.id);
    if (group === null || visibility[group] || layer.type === 'background') return layer;
    return { ...layer, layout: { ...layer.layout, visibility: 'none' } };
  });
}
