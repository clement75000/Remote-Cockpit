import { Map as MapLibreMap, addProtocol, setWorkerUrl } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { DEM_SCHEME } from '../models/dem-tiles';
import { buildMapStyle } from '../models/map-style';
import { demLoader } from './dem-protocol';
import { cameraOptions, pitchOptions } from './map-options';
import type { MapViewProps } from './map-view-props';

// MapLibre locates its worker relative to its own module, which bundlers' dependency
// pre-bundling breaks. Hand it the bundled asset URL explicitly (dev and production).
setWorkerUrl(maplibreWorkerUrl);
addProtocol(DEM_SCHEME.terrarium, demLoader('terrarium'));
addProtocol(DEM_SCHEME.mapbox, demLoader('mapbox'));

/** WebGL is required by MapLibre; old tablets and some locked-down browsers lack it. */
export function canUseWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** The map as first shown; `null` when WebGL is present but unusable (e.g. context limit reached). */
export function createMap(
  container: HTMLElement,
  props: Omit<MapViewProps, 'ref'>,
): MapLibreMap | null {
  try {
    return new MapLibreMap({
      container,
      style: buildMapStyle(props.sources, props.built, props),
      ...cameraOptions(props.initialCamera),
      attributionControl: { compact: true },
      // No label fade-in/out. A fade keeps MapLibre repainting at the display's refresh rate
      // (60-144 fps) for 300 ms after each camera move, and the follow loop moves the camera
      // more often than that, so the map never stopped repainting. On the simulator PC those
      // WebGL frames competed with MSFS for the GPU and CPU: the sim fell to a quarter of its
      // frame rate on this page.
      fadeDuration: 0,
      ...pitchOptions(props.maxPitch),
    });
  } catch {
    return null;
  }
}
