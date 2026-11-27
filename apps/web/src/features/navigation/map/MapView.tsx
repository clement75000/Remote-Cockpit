import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { GeoJSONSource, Map as MapLibreMap, setWorkerUrl } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { motionSample, predictPosition, trackVectorEnd } from '@remote-cockpit/maps';
import type { GeoPoint, TrafficTarget } from '@remote-cockpit/domain';
import type { Airport, TaxiRoute } from '@remote-cockpit/maps';
import type { MapTileSourceDto, NetworkCoverageDto } from '@remote-cockpit/shared';
import { touchTarget, type BuiltTheme } from '@remote-cockpit/ui';
import { parseLabelImageId } from '../models/airport-layers';
import type { MapLayerVisibility } from '../models/map-layers';
import { followZoom, mapBearing, type MapOrientation } from '../models/map-camera';
import { looksTheSame, type OwnshipFrame } from '../models/map-redraw';
import {
  BASEMAP_SOURCE,
  OWNSHIP_SOURCE,
  buildMapStyle,
  ownshipFeatures,
  type MapContent,
  type OwnshipFeatureCollection,
} from '../models/map-style';
import { emptyRangeRings, type RangeRingFeatureCollection } from '../models/range-ring-layers';
import { TRAFFIC_SOURCE, trafficFeatures } from '../models/traffic-layers';
import { LABEL_PIXEL_RATIO, drawLabel } from './label-icon';
import { OWNSHIP_PIXEL_RATIO, drawOwnshipIcon } from './ownship-icon';
import { createRangeRingDrawer } from './range-ring-drawer';

export interface MapSample {
  readonly position: GeoPoint;
  readonly heading: number;
  readonly track: number;
  readonly groundSpeed: number;
  readonly onGround: boolean;
  /** Client time (ms) the sample arrived: dead reckoning starts from here. */
  readonly receivedAt: number;
}

export interface MapViewHandle {
  zoomIn(): void;
  zoomOut(): void;
  /** One-touch zoom presets (GATE / TAXI / RWY, docs/architecture/17 §8.4.1). */
  zoomTo(zoom: number): void;
}

export interface MapViewProps {
  readonly sources: readonly MapTileSourceDto[];
  readonly built: BuiltTheme;
  /** Airport diagram drawn under the own-ship (Phase 3); `null` = none. */
  readonly airport: Airport | null;
  /** Cleared taxi route (Phase 4); `null` = none. */
  readonly route: TaxiRoute | null;
  /** Active flight plan and its sequencing (Phase 5); `null` = none. */
  readonly flightPlan: NonNullable<MapContent['flightPlan']> | null;
  /** Other aircraft around (Phase 5+); `null` = none. */
  readonly traffic: {
    readonly targets: readonly TrafficTarget[];
    readonly ownAltitudeFt: number | null;
  } | null;
  /** Online ATC coverage (Phase 9); `null` = none. */
  readonly coverage: NetworkCoverageDto | null;
  /** Layer filter chosen by the pilot. */
  readonly visibility: MapLayerVisibility;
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

// At most 20 fps: smooth enough for a 5 Hz source, and a second screen on the simulator PC (or a
// tablet battery) pays a third less than at 30 fps. Frames that would look the same as the last
// one are skipped altogether (`looksTheSame`).
const FRAME_INTERVAL_MS = 50;
const TRACK_VECTOR_MINUTES = 1;
/** Movement that counts as a deliberate pan rather than a tap. */
const DRAG_THRESHOLD_PX = 6;

const useStyles = makeStyles({
  // MapLibre's stylesheet forces `position: relative` on the container, so size it in normal
  // flow; the parent frame has an explicit height.
  container: {
    width: '100%',
    height: '100%',
    // MapLibre's attribution control is white by default: follow the theme instead, so it does
    // not glare in Night mode.
    '& .maplibregl-ctrl.maplibregl-ctrl-attrib': {
      backgroundColor: tokens.colorNeutralBackground2,
      color: tokens.colorNeutralForeground2,
    },
    '& .maplibregl-ctrl-attrib a': { color: tokens.colorNeutralForeground2 },
    // Keep the attribution left of the map keys' column (MapControls), never under it.
    '& .maplibregl-ctrl-bottom-right': {
      right: `calc(${tokens.spacingHorizontalS} + ${touchTarget.minimum})`,
    },
  },
  /** The attribution button's icon is a dark image: invert it on dark themes. */
  darkControls: { '& .maplibregl-ctrl-attrib-button': { filter: 'invert(1)' } },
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
  // What the own-ship source shows: a restyle carries it so MapLibre's diff leaves it alone.
  const ownshipData = useRef<OwnshipFeatureCollection>(ownshipFeatures(null, 0, null));
  const rangeRingData = useRef<RangeRingFeatureCollection>(emptyRangeRings());

  useImperativeHandle(ref, () => ({
    // Instant steps: an animated zoom would be cancelled by the follow loop's per-frame jumpTo,
    // so while following a moving aircraft the buttons would hardly change the zoom.
    zoomIn: () => mapRef.current?.setZoom(mapRef.current.getZoom() + 1),
    zoomTo: (zoom: number) => mapRef.current?.setZoom(zoom),
    zoomOut: () => mapRef.current?.setZoom(mapRef.current.getZoom() - 1),
  }));

  // Create the map once; the animation loop reads the latest props through `latest`.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container,
        style: buildMapStyle(latest.current.sources, latest.current.built, {
          airport: latest.current.airport,
          route: latest.current.route,
          flightPlan: latest.current.flightPlan,
          coverage: latest.current.coverage,
          visibility: latest.current.visibility,
          traffic: latest.current.traffic,
        }),
        center: [0, 20],
        zoom: 2,
        attributionControl: { compact: true },
        // No label fade-in/out. A fade keeps MapLibre repainting at the display's refresh rate
        // (60-144 fps) for 300 ms after each camera move, and the follow loop moves the camera
        // more often than that, so the map never stopped repainting. On the simulator PC those
        // WebGL frames competed with MSFS for the GPU and CPU: the sim fell to a quarter of its
        // frame rate on this page.
        fadeDuration: 0,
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

    // Icon and label ids embed the theme id, so a theme change asks for new images here.
    map.setMissingStyleImageResolver((id) => {
      if (map.hasImage(id)) return;
      const { theme } = latest.current.built;
      if (id.startsWith('traffic-icon-')) {
        const icon = drawOwnshipIcon({
          fill: theme.avSelected,
          outline: theme.colorNeutralBackground1,
        });
        if (icon) map.addImage(id, icon, { pixelRatio: OWNSHIP_PIXEL_RATIO });
        return;
      }
      if (id.startsWith('ownship-')) {
        const icon = drawOwnshipIcon({
          fill: theme.colorNeutralForeground1,
          outline: theme.colorNeutralBackground1,
        });
        if (icon) map.addImage(id, icon, { pixelRatio: OWNSHIP_PIXEL_RATIO });
        return;
      }
      const label = parseLabelImageId(id);
      const image = label ? drawLabel(label.style, label.text, theme) : null;
      if (image) map.addImage(id, image, { pixelRatio: LABEL_PIXEL_RATIO });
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
    // What the last frame drew. Frames that would look the same are skipped, so a parked aircraft
    // costs no GPU time (tablet battery, simulator PC).
    let drawn: OwnshipFrame | 'none' | null = null;
    // The initial style already holds the traffic it was built with.
    let drawnTraffic = latest.current.traffic;
    const drawOwnship = (source: GeoJSONSource, data: OwnshipFeatureCollection) => {
      ownshipData.current = data;
      void source.setData(data);
    };
    // Rings follow the aircraft and the zoom; redrawn only when their picture changes.
    const drawRangeRings = createRangeRingDrawer(map, rangeRingData);
    const project = (p: GeoPoint) => map.project([p.lon, p.lat]);
    const render = (now: number) => {
      frame = requestAnimationFrame(render);
      if (now - lastFrame < FRAME_INTERVAL_MS) return;
      lastFrame = now;
      const { sample, follow, orientation, traffic, visibility } = latest.current;
      // Traffic labels follow the own altitude, so traffic changes at telemetry rate: update its
      // source in place rather than restyling the whole map each time.
      const trafficSource = map.getSource(TRAFFIC_SOURCE);
      if (traffic !== drawnTraffic && trafficSource instanceof GeoJSONSource) {
        drawnTraffic = traffic;
        void trafficSource.setData(
          trafficFeatures(traffic?.targets ?? [], traffic?.ownAltitudeFt ?? null),
        );
      }
      const source = map.getSource(OWNSHIP_SOURCE);
      if (!(source instanceof GeoJSONSource)) return;
      if (!sample) {
        drawRangeRings(null, 0, visibility.rangeRings);
        if (drawn !== 'none') drawOwnship(source, ownshipFeatures(null, 0, null));
        drawn = 'none';
        return;
      }
      const motion = motionSample(sample.position, sample.track, sample.groundSpeed);
      const position = predictPosition(motion, Date.now() - sample.receivedAt);
      const bearing = mapBearing(orientation, sample.track);
      const vectorEnd = trackVectorEnd({ ...motion, position }, TRACK_VECTOR_MINUTES);
      const next: OwnshipFrame = { position, vectorEnd, heading: sample.heading, bearing, follow };
      const previous = drawn === null || drawn === 'none' ? null : drawn;
      const shown =
        previous !== null && (zoomedToAircraft || !follow) && looksTheSame(project, previous, next)
          ? previous
          : next;
      const same = shown !== next;
      // The rings stay centred on the own-ship as drawn: they move in the frames it moves in, not
      // in frames of their own (each source update is one more repaint).
      drawRangeRings(shown.position, sample.track, visibility.rangeRings);
      if (same) return;
      drawn = next;
      drawOwnship(source, ownshipFeatures(position, sample.heading, vectorEnd));
      if (follow) {
        map.jumpTo({
          center: [position.lon, position.lat],
          bearing,
          ...(zoomedToAircraft ? {} : { zoom: followZoom(sample.onGround) }),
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

  // Theme, tile source or airport changed: restyle in place (MapLibre diffs the style against the
  // live map). The map was created with the initial style, so only later changes are applied.
  // The own-ship and the traffic are drawn by the frame loop; the style carries what they show
  // now, so the diff leaves them untouched instead of blanking them.
  const { sources, built, airport, route, flightPlan, coverage, visibility } = props;
  const appliedStyle = useRef({ sources, built, airport, route, flightPlan, coverage, visibility });
  useEffect(() => {
    const applied = appliedStyle.current;
    if (
      applied.sources === sources &&
      applied.built === built &&
      applied.airport === airport &&
      applied.route === route &&
      applied.flightPlan === flightPlan &&
      applied.coverage === coverage &&
      applied.visibility === visibility
    )
      return;
    appliedStyle.current = { sources, built, airport, route, flightPlan, coverage, visibility };
    mapRef.current?.setStyle(
      buildMapStyle(sources, built, {
        airport,
        route,
        flightPlan,
        coverage,
        visibility,
        traffic: latest.current.traffic,
        ownship: ownshipData.current,
        rangeRings: rangeRingData.current,
      }),
    );
  }, [sources, built, airport, route, flightPlan, coverage, visibility]);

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
  const dark = props.built.definition.mode === 'dark';
  return (
    <div
      ref={containerRef}
      className={mergeClasses(styles.container, dark && styles.darkControls)}
      data-testid="moving-map"
    />
  );
}
