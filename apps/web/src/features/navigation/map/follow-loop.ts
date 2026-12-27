import { GeoJSONSource, type Map as MapLibreMap } from 'maplibre-gl';
import type { GeoPoint } from '@remote-cockpit/domain';
import { followStep, followZoom } from '../models/map-camera';
import { looksTheSame, type OwnshipFrame } from '../models/map-redraw';
import { ownshipFrame } from '../models/ownship-frame';
import { TRAFFIC_SOURCE, trafficFeatures } from '../models/traffic-layers';
import type { FollowCamera, MapOverlay } from './map-extension';
import type { LatestProps } from './map-view-props';

// At most 2 fps: every map frame is CPU and GPU time, which a browser on the simulator PC takes
// from MSFS (and a tablet from its battery). The aircraft then steps a few pixels at a time while
// taxiing. Frames that would look the same as the last one are skipped altogether
// (`looksTheSame`).
const FRAME_INTERVAL_MS = 500;

export interface FollowLoop {
  /** Redraws the overlay: its colours and layer toggles are not in the map's style. */
  paint(): void;
  stop(): void;
}

/** Moves the own-ship, the traffic and, while following, the camera. */
export function startFollowLoop(
  map: Pick<MapLibreMap, 'on' | 'project' | 'jumpTo' | 'getSource'>,
  latest: LatestProps,
  overlay: MapOverlay,
  camera?: FollowCamera,
): FollowLoop {
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // A remembered view keeps the pilot's zoom: only a first visit zooms in on the aircraft.
  let zoomedToAircraft = latest.current.initialCamera !== null;
  // What the last frame drew. Frames that would look the same are skipped, so a parked aircraft
  // costs no GPU time (tablet battery, simulator PC).
  let drawn: (OwnshipFrame & { readonly track: number }) | 'none' | null = null;
  // The initial style already holds the traffic it was built with.
  let drawnTraffic = latest.current.traffic;
  const project = (p: GeoPoint) => map.project([p.lon, p.lat]);
  const paint = () => {
    const { visibility, built } = latest.current;
    overlay.draw({ aircraft: drawn === 'none' ? null : drawn, built, visibility });
  };
  // In the same frame as every map repaint (pan, zoom, follow), so the two never drift apart.
  map.on('render', paint);

  const updateTraffic = () => {
    // Traffic labels follow the own altitude, so traffic changes at telemetry rate: update its
    // source in place rather than restyling the whole map each time.
    const { traffic } = latest.current;
    const source = map.getSource(TRAFFIC_SOURCE);
    if (traffic === drawnTraffic || !(source instanceof GeoJSONSource)) return;
    drawnTraffic = traffic;
    void source.setData(trafficFeatures(traffic?.targets ?? [], traffic?.ownAltitudeFt ?? null));
  };

  const render = () => {
    updateTraffic();
    const { sample, follow } = latest.current;
    if (!sample) {
      if (drawn !== 'none') {
        drawn = 'none';
        paint();
      }
      return;
    }
    const flat = ownshipFrame(sample, latest.current, Date.now());
    const next = camera ? { ...flat, bearing: camera.bearing(sample) } : flat;
    const previous = drawn === 'none' ? null : drawn;
    const settled = zoomedToAircraft || !follow;
    const pixelsPerFoot = camera?.pixelsPerFoot() ?? 0;
    if (previous !== null && settled && looksTheSame(project, previous, next, pixelsPerFoot)) {
      if (overlay.outdated?.()) paint();
      return;
    }
    drawn = { ...next, track: sample.track };
    if (follow) {
      // The camera move repaints the map, and the overlay with it ('render').
      const first = !zoomedToAircraft;
      map.jumpTo(
        camera?.step(next, first) ?? followStep(next, first ? followZoom(sample.onGround) : null),
      );
      zoomedToAircraft = true;
    } else {
      // The map itself has not changed: only the overlay is redrawn.
      paint();
    }
  };
  // A timer, not a requestAnimationFrame loop: an animation frame requested every display
  // refresh keeps Chrome's whole frame pipeline (page, compositor, GPU process) awake at 60-144
  // Hz even when nothing is drawn. One animation frame is requested per tick, to draw in sync
  // with the display.
  const tick = () => {
    timer = setTimeout(tick, FRAME_INTERVAL_MS);
    frame = requestAnimationFrame(render);
  };
  tick();

  return {
    paint,
    stop() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      overlay.remove();
    },
  };
}
