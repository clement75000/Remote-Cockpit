import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { mergeClasses } from '@fluentui/react-components';
import { BASEMAP_SOURCE } from '../models/map-style';
import { canUseWebGL, createMap } from './create-map';
import { createFlatOverlay } from './flat-overlay';
import { startFollowLoop, type FollowLoop } from './follow-loop';
import { keepLayersOnTop } from './map-extension';
import { readCamera } from './map-options';
import type { MapViewProps } from './map-view-props';
import { useMapViewStyles } from './map-view-styles';
import { resolveMissingImages } from './missing-images';
import { useRestyle } from './use-restyle';
import { detectUserMoves } from './user-moved';

export type { MapSample } from '../models/ownship-frame';
export type { MapViewHandle, MapViewProps } from './map-view-props';

/**
 * The only component that talks to MapLibre (ADR-0006). Imperative by necessity, kept small: the
 * modules beside it each hold one part, and a page adds its own drawing through `extend`.
 */
export function MapView({ ref, ...props }: MapViewProps) {
  const styles = useMapViewStyles();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  // The follow loop reads the latest props through this ref, without re-creating the map.
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });
  const [unsupported, setUnsupported] = useState(() => !canUseWebGL());
  // Set while the map exists.
  const loopRef = useRef<FollowLoop | null>(null);

  useImperativeHandle(ref, () => ({
    // Instant steps: an animated zoom would be cancelled by the follow loop's per-frame jumpTo,
    // so while following a moving aircraft the buttons would hardly change the zoom.
    zoomIn: () => mapRef.current?.setZoom(mapRef.current.getZoom() + 1),
    zoomTo: (zoom: number) => mapRef.current?.setZoom(zoom),
    zoomOut: () => mapRef.current?.setZoom(mapRef.current.getZoom() - 1),
  }));

  // Create the map once; everything attached to it reads the latest props through `latest`.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const map = createMap(container, latest.current);
    if (!map) {
      queueMicrotask(() => {
        setUnsupported(true);
      });
      return;
    }
    mapRef.current = map;
    resolveMissingImages(map, () => latest.current.built);
    const stopDetecting = detectUserMoves(map, () => {
      latest.current.onUserMoved();
    });
    map.on('moveend', () => {
      latest.current.onCameraChange(readCamera(map));
    });
    map.on('error', (event) => {
      if ('sourceId' in event && event.sourceId === BASEMAP_SOURCE)
        latest.current.onBaseMapError?.();
    });
    const additions = latest.current.extend?.(map);
    if (additions) keepLayersOnTop(map, additions.layers);
    const overlay = additions?.overlay ?? createFlatOverlay(map);
    const loop = startFollowLoop(map, latest, overlay, additions?.camera);
    loopRef.current = loop;

    return () => {
      loopRef.current = null;
      loop.stop();
      stopDetecting();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useRestyle(mapRef, latest, props);

  // The overlay's colours and layer toggles (track vector, range rings) are not in the style.
  const { built, visibility, orientation } = props;
  useEffect(() => {
    loopRef.current?.paint();
  }, [built, visibility]);

  // Leaving track-up while not following: return to north-up immediately.
  useEffect(() => {
    if (orientation === 'northUp') mapRef.current?.rotateTo(0, { duration: 300 });
  }, [orientation]);

  useEffect(() => {
    if (unsupported) latest.current.onUnsupported?.();
  }, [unsupported]);

  if (unsupported) {
    return (
      <div className={styles.unsupported} role="status">
        The moving map needs WebGL, which this browser or device does not provide.
      </div>
    );
  }
  const dark = built.definition.mode === 'dark';
  return (
    <div
      ref={containerRef}
      className={mergeClasses(styles.container, dark && styles.darkControls)}
      data-testid="moving-map"
    />
  );
}
