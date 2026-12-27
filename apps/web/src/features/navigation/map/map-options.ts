import type { MapOptions, Map as MapLibreMap } from 'maplibre-gl';
import type { MapCamera } from '../state/map-view-store';

/** The remembered camera as MapLibre options; without one, the world seen from above. */
export function cameraOptions(
  camera: MapCamera | null,
): Required<Pick<MapOptions, 'center' | 'zoom' | 'bearing' | 'pitch'>> {
  return {
    center: camera ? [camera.center.lon, camera.center.lat] : [0, 20],
    zoom: camera?.zoom ?? 2,
    bearing: camera?.bearing ?? 0,
    pitch: camera?.pitch ?? 0,
  };
}

/**
 * How far gestures may tilt the map. `maxPitch` also holds MapLibre's two-finger tilt, so at 0 no
 * gesture tilts the map.
 */
export function pitchOptions(maxPitch = 0): Pick<MapOptions, 'maxPitch' | 'pitchWithRotate'> {
  return { maxPitch, pitchWithRotate: maxPitch > 0 };
}

/** The camera to remember. */
export function readCamera(
  map: Pick<MapLibreMap, 'getCenter' | 'getZoom' | 'getBearing' | 'getPitch'>,
): MapCamera {
  const center = map.getCenter();
  return {
    center: { lat: center.lat, lon: center.lng },
    zoom: map.getZoom(),
    bearing: map.getBearing(),
    pitch: map.getPitch(),
  };
}
