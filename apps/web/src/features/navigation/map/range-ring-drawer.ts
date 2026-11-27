import { GeoJSONSource, type Map as MapLibreMap } from 'maplibre-gl';
import type { GeoPoint } from '@remote-cockpit/domain';
import {
  RANGE_RING_SOURCE,
  emptyRangeRings,
  rangeRingFeatures,
  rangeRingKey,
  rangeRingLabelBearing,
  rangeRingStepNm,
  type RangeRingFeatureCollection,
} from '../models/range-ring-layers';

/**
 * Draws the range rings from the frame loop, only when their picture changes. `data` receives
 * what the source shows, so a restyle carries it and MapLibre's diff leaves the rings alone.
 */
export function createRangeRingDrawer(
  map: MapLibreMap,
  data: { current: RangeRingFeatureCollection },
): (center: GeoPoint | null, track: number, enabled: boolean) => void {
  let drawn = '';
  return (center, track, enabled) => {
    // Hidden layer: no work at all. The key resets, so turning the rings back on redraws them.
    if (!enabled) {
      drawn = 'off';
      return;
    }
    const source = map.getSource(RANGE_RING_SOURCE);
    if (!(source instanceof GeoJSONSource)) return;
    const zoom = map.getZoom();
    const container = map.getContainer();
    const viewport = Math.min(container.clientWidth, container.clientHeight);
    const step = center ? rangeRingStepNm(zoom, center.lat, viewport) : null;
    // Labels hold a fixed screen side: in north-up a turn no longer rebuilds the rings.
    const labelBearing = rangeRingLabelBearing(map.getBearing(), track);
    const key = center && step ? rangeRingKey(center, step, labelBearing, zoom) : 'none';
    if (key === drawn) return;
    drawn = key;
    data.current = step ? rangeRingFeatures(center, step, labelBearing) : emptyRangeRings();
    void source.setData(data.current);
  };
}
