import type { MapOptions, Map as MapLibreMap } from 'maplibre-gl';
import type { MapCamera } from '../state/map-view-store';

/** The remembered camera as MapLibre options; without one, the world seen from above. */
export function cameraOptions(
  camera: MapCamera | null,
): Required<Pick<MapOptions, 'center' | 'zoom' | 'bearing'>> {
  return {
    center: camera ? [camera.center.lon, camera.center.lat] : [0, 20],
    zoom: camera?.zoom ?? 2,
    bearing: camera?.bearing ?? 0,
  };
}

/** The camera to remember. */
export function readCamera(
  map: Pick<MapLibreMap, 'getCenter' | 'getZoom' | 'getBearing'>,
): MapCamera {
  const center = map.getCenter();
  return {
    center: { lat: center.lat, lon: center.lng },
    zoom: map.getZoom(),
    bearing: map.getBearing(),
  };
}
