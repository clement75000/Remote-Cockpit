import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { GeoJSONSource, Map as MapLibreMap, setWorkerUrl } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { makeStyles, tokens } from '@fluentui/react-components';
import { motionSample, predictPosition, trackVectorEnd } from '@remote-cockpit/maps';
import type { GeoPoint } from '@remote-cockpit/domain';
import type { MapTileSourceDto } from '@remote-cockpit/shared';
import type { BuiltTheme } from '@remote-cockpit/ui';
import { FOLLOW_ZOOM, mapBearing, type MapOrientation } from '../models/map-camera';
import {
  BASEMAP_SOURCE,
  OWNSHIP_SOURCE,
  buildMapStyle,
  ownshipFeatures,
} from '../models/map-style';
import { OWNSHIP_PIXEL_RATIO, drawOwnshipIcon } from './ownship-icon';

export interface MapSample {
  readonly position: GeoPoint;
  readonly heading: number;
  readonly track: number;
  readonly groundSpeed: number;
  /** Client time (ms) the sample arrived: dead reckoning starts from here. */
  readonly receivedAt: number;
}

export interface MapViewHandle {
  zoomIn(): void;
  zoomOut(): void;
}

export interface MapViewProps {
  readonly sources: readonly MapTileSourceDto[];
  readonly built: BuiltTheme;
  readonly sample: MapSample | null;
  readonly orientation: MapOrientation;
  readonly follow: boolean;
  /** The pilot panned or rotated the map: stop following. */
  readonly onUserMoved: () => void;
  readonly onBaseMapError?: () => void;
  readonly ref?: Ref<MapViewHandle>;
}

// MapLibre locates its worker relative to its own module, which bundlers' dependency
// pre-bundling breaks. Hand it the bundled asset URL explicitly (dev and production).
setWorkerUrl(maplibreWorkerUrl);

const FRAME_INTERVAL_MS = 33; // ~30 fps is plenty for a 5 Hz source and saves tablet battery
const TRACK_VECTOR_MINUTES = 1;
/** Movement that counts as a deliberate pan rather than a tap. */
const DRAG_THRESHOLD_PX = 6;

const useStyles = makeStyles({
  // MapLibre's stylesheet forces `position: relative` on the container, so size it in normal
  // flow; the parent frame has an explicit height.
  container: { width: '100%', height: '100%' },
  unsupported: {
    width: '100%',
    height: '100%',
    display: 'grid',
    placeItems: 'center',
    padding: tokens.spacingHorizontalL,
    textAlign: 'center',
    color: tokens.colorNeutralForeground2,
  },
});

/** WebGL is required by MapLibre; old tablets and some locked-down browsers lack it. */
function canUseWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** The only component that talks to MapLibre (ADR-0006). Imperative by necessity, kept small. */
export function MapView({ ref, ...props }: MapViewProps) {
  const styles = useStyles();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  // The animation loop reads the latest props through this ref, without re-creating the map.
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });
  const [unsupported, setUnsupported] = useState(() => !canUseWebGL());

  useImperativeHandle(ref, () => ({
    zoomIn: () => mapRef.current?.zoomIn(),
    zoomOut: () => mapRef.current?.zoomOut(),
  }));

  // Create the map once; the animation loop reads the latest props through `latest`.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container,
        style: buildMapStyle(latest.current.sources, latest.current.built),
        center: [0, 20],
        zoom: 2,
        attributionControl: { compact: true },
        pitchWithRotate: false,
        maxPitch: 0,
      });
    } catch {
      // WebGL present but unusable (e.g. context limit reached): show the fallback.
      queueMicrotask(() => {
        setUnsupported(true);
      });
      return;
    }
    mapRef.current = map;

    // The own-ship icon id embeds the theme id, so a theme change asks for a new icon here.
    map.setMissingStyleImageResolver((id) => {
      if (!id.startsWith('ownship-') || map.hasImage(id)) return;
      const { theme } = latest.current.built;
      const icon = drawOwnshipIcon({
        fill: theme.colorNeutralForeground1,
        outline: theme.colorNeutralBackground1,
      });
      if (icon) map.addImage(id, icon, { pixelRatio: OWNSHIP_PIXEL_RATIO });
    });
    // Detect the pilot's drag at pointer level: the follow loop's per-frame jumpTo would
    // otherwise cancel MapLibre's drag gesture before 'dragstart' is ever emitted.
    const canvas = map.getCanvasContainer();
    let pressedAt: { x: number; y: number } | null = null;
    const onPointerDown = (event: PointerEvent) => {
      pressedAt = { x: event.clientX, y: event.clientY };
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!pressedAt) return;
      if (Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) < DRAG_THRESHOLD_PX)
        return;
      pressedAt = null;
      latest.current.onUserMoved();
    };
    const onPointerUp = () => {
      pressedAt = null;
    };
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    map.on('rotatestart', (event) => {
      if (event.originalEvent) latest.current.onUserMoved();
    });
    map.on('error', (event) => {
      if ('sourceId' in event && event.sourceId === BASEMAP_SOURCE)
        latest.current.onBaseMapError?.();
    });

    let frame = 0;
    let lastFrame = 0;
    let zoomedToAircraft = false;
    const render = (now: number) => {
      frame = requestAnimationFrame(render);
      if (now - lastFrame < FRAME_INTERVAL_MS) return;
      lastFrame = now;
      const { sample, follow, orientation } = latest.current;
      const source = map.getSource(OWNSHIP_SOURCE);
      if (!(source instanceof GeoJSONSource)) return;
      if (!sample) {
        void source.setData(ownshipFeatures(null, 0, null));
        return;
      }
      const motion = motionSample(sample.position, sample.track, sample.groundSpeed);
      const position = predictPosition(motion, Date.now() - sample.receivedAt);
      const vectorEnd = trackVectorEnd({ ...motion, position }, TRACK_VECTOR_MINUTES);
      void source.setData(ownshipFeatures(position, sample.heading, vectorEnd));
      if (follow) {
        map.jumpTo({
          center: [position.lon, position.lat],
          bearing: mapBearing(orientation, sample.track),
          ...(zoomedToAircraft ? {} : { zoom: FOLLOW_ZOOM }),
        });
        zoomedToAircraft = true;
      }
    };
    frame = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Theme or tile source changed: restyle in place (MapLibre diffs the style). The map was
  // created with the initial style, so only later changes are applied.
  const { sources, built } = props;
  const appliedStyle = useRef({ sources, built });
  useEffect(() => {
    if (appliedStyle.current.sources === sources && appliedStyle.current.built === built) return;
    appliedStyle.current = { sources, built };
    mapRef.current?.setStyle(buildMapStyle(sources, built));
  }, [sources, built]);

  // Leaving track-up while not following: return to north-up immediately.
  const { orientation } = props;
  useEffect(() => {
    if (orientation === 'northUp') mapRef.current?.rotateTo(0, { duration: 300 });
  }, [orientation]);

  if (unsupported) {
    return (
      <div className={styles.unsupported} role="status">
        The moving map needs WebGL, which this browser or device does not provide.
      </div>
    );
  }
  return <div ref={containerRef} className={styles.container} data-testid="moving-map" />;
}
