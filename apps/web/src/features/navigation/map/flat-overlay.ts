import type { Map as MapLibreMap } from 'maplibre-gl';
import { EMPTY_OVERLAY, overlayPicture } from '../models/ownship-overlay';
import type { MapOverlay } from './map-extension';
import { createOwnshipOverlay } from './ownship-overlay-canvas';

/**
 * The own-ship, its track vector and the range rings, drawn over the map in screen space
 * (`overlayPicture`): MapLibre itself only repaints when the camera moves.
 */
export function createFlatOverlay(map: MapLibreMap): MapOverlay {
  const box = map.getContainer();
  const canvas = createOwnshipOverlay(box);
  return {
    draw({ aircraft, built, visibility }) {
      const picture = aircraft
        ? overlayPicture((p) => map.project([p.lon, p.lat]), {
            aircraft,
            mapBearing: map.getBearing(),
            zoom: map.getZoom(),
            viewportPx: Math.min(box.clientWidth, box.clientHeight),
            visibility,
          })
        : EMPTY_OVERLAY;
      canvas.draw(picture, built);
    },
    remove() {
      canvas.remove();
    },
  };
}
