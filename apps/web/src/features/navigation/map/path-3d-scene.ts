import type { Map as MapLibreMap } from 'maplibre-gl';
import { feet, feetToMeters, meters, type Meters } from '@remote-cockpit/domain';
import { parseHex, type BuiltTheme } from '@remote-cockpit/ui';
import type { OwnshipFrame } from '../models/map-redraw';
import type { MapSample } from '../models/ownship-frame';
import { mercatorPerMeter, mercatorPerPixel, toMercator } from '../models/mercator';
import type { Path3d } from '../models/path-3d';
import { pathMesh, type PathMesh } from '../models/path-3d-mesh';
import {
  EMPTY_PICTURE,
  path3dPicture,
  pixelsPerMeterUp,
  type VnavMark,
} from '../models/path-3d-picture';
import type { Box } from '../models/label-layout';
import { verticalExaggeration, type Exaggeration } from '../models/vertical-exaggeration';
import {
  FOLLOW_ZOOM_3D,
  routeView,
  viewBearing,
  viewPitch,
  viewTrack,
  type View3d,
} from '../models/view-3d';
import type { MapAdditions, OverlayScene } from './map-extension';
import { createPath3dLayer, type SceneCamera } from './path-3d-layer';
import { createPath3dOverlay } from './path-3d-overlay';

/** What the scene uses of the map (tests supply a fake). */
export type SceneMap = Pick<
  MapLibreMap,
  | 'getCenter'
  | 'getCenterElevation'
  | 'getContainer'
  | 'getPitch'
  | 'getZoom'
  | 'jumpTo'
  | 'on'
  | 'setCenterClampedToGround'
  | 'setCenterElevation'
  | 'setTransformCameraUpdate'
  | 'triggerRepaint'
>;

export interface Path3dSceneOptions {
  readonly view: View3d;
  /** The map reopens where the pilot left it: the scene then leaves the camera alone. */
  readonly restored: boolean;
  /** Altitude the camera looks at until it follows the aircraft. */
  readonly lookAt: Meters;
  /** The vertical scale changed: the one factor for everything drawn at an altitude. */
  readonly onExaggeration: (factor: Exaggeration) => void;
}

/** The 3D vertical path on one map (FR-NAV-13, ADR-0025): what it shows and how it is seen. */
export interface Path3dScene {
  /** Attaches the scene to a map (`MapViewProps.extend`). */
  readonly extend: (map: SceneMap) => MapAdditions;
  /** The path, or its colours, changed: redraws it in place. */
  setPath(path: Path3d | null, built: BuiltTheme): void;
  /** Where VNAV sees the aircraft: drawn with the next frame of the follow loop. */
  setVnav(vnav: VnavMark | null): void;
  /** Looks at the path another way, centred on the aircraft. */
  setView(view: View3d): void;
}

/** Without a path the scale still needs a height to fit. */
const MIN_TOP = feetToMeters(feet(1_000));

/** Under the map's controls: the scale, the keys along the right edge, the map's credits. */
const coveredBoxes = (width: number, height: number): Box[] => [
  { x: 0, y: 0, width: 210, height: 40 },
  { x: width - 92, y: 0, width: 92, height },
  { x: width - 290, y: height - 36, width: 290, height: 36 },
];

const sameMark = (a: VnavMark | null, b: VnavMark | null): boolean =>
  a?.pathAltitude === b?.pathAltitude &&
  a?.distanceNm === b?.distanceNm &&
  a?.label === b?.label &&
  a?.caution === b?.caution;

export function createPath3dScene(options: Path3dSceneOptions): Path3dScene {
  let map: SceneMap | null = null;
  let view = options.view;
  let path: Path3d | null = null;
  let vnav: VnavMark | null = null;
  let vnavDrawn: VnavMark | null = null;
  let layerInput: { mesh: PathMesh; color: ReturnType<typeof parseHex> } | null = null;
  let factor: Exaggeration | null = null;
  let lookAt = options.lookAt;
  let aircraft: OverlayScene['aircraft'] = null;
  let track: number | null = null;
  let placed = options.restored;

  const viewportHeight = () => map?.getContainer().clientHeight ?? 1;

  /** Height of the point the camera looks at, as drawn: settles the factor for the view first. */
  const elevationFor = (zoom: number, latitude: number): number => {
    const top = meters(Math.max(MIN_TOP, path?.top ?? 0));
    const next = verticalExaggeration(
      { zoom, latitude, viewportHeightPx: viewportHeight(), top },
      factor,
    );
    if (next !== factor) {
      factor = next;
      options.onExaggeration(next);
    }
    return lookAt * next;
  };

  /** For changes that move the scale but not the camera: another path, another map size. */
  const settle = () => {
    if (!map) return;
    const elevation = elevationFor(map.getZoom(), map.getCenter().lat);
    if (Math.abs(elevation - map.getCenterElevation()) > 1) map.setCenterElevation(elevation);
  };

  const camera = (on: SceneMap): SceneCamera => {
    const center = on.getCenter();
    const box = on.getContainer();
    return {
      latitude: center.lat,
      centerX: toMercator({ lat: center.lat, lon: center.lng }).x,
      pixel: mercatorPerPixel(on.getZoom()),
      width: box.clientWidth,
      height: box.clientHeight,
      exaggeration: factor ?? 1,
    };
  };

  const lookAtAircraft = (frame: OwnshipFrame) => {
    if (frame.altitudeFt !== null) lookAt = feetToMeters(frame.altitudeFt);
  };

  /** Without an aircraft: the whole route, once there is one to show. */
  const showRoute = () => {
    if (placed || !map || !path) return;
    const box = map.getContainer();
    const whole = routeView(path.sections.flat(), {
      width: box.clientWidth,
      height: box.clientHeight,
    });
    if (!whole) return;
    placed = true;
    track ??= whole.track;
    map.jumpTo({
      center: [whole.center.lon, whole.center.lat],
      zoom: whole.zoom,
      bearing: viewBearing(view, track),
      pitch: viewPitch(view),
    });
  };

  return {
    extend(on) {
      map = on;
      const layer = createPath3dLayer(
        () => layerInput,
        () => camera(on),
      );
      const overlay = createPath3dOverlay(on.getContainer());
      // The camera looks at the aircraft in the air, not at the ground below it: it then stays in
      // the middle of the map at any zoom. Applied to every camera change, so that the height
      // follows the vertical scale within the same frame.
      on.setCenterClampedToGround(false);
      on.setTransformCameraUpdate(({ zoom, center }) => ({
        elevation: elevationFor(zoom, center.lat),
      }));
      on.on('resize', settle);
      settle();
      showRoute();
      return {
        layers: [layer],
        overlay: {
          outdated: () => !sameMark(vnav, vnavDrawn),
          draw(scene) {
            aircraft = scene.aircraft;
            vnavDrawn = vnav;
            const frame = layer.frame();
            const picture = frame
              ? path3dPicture(frame, {
                  path,
                  aircraft:
                    aircraft && aircraft.altitudeFt !== null
                      ? {
                          position: aircraft.position,
                          heading: aircraft.heading,
                          altitude: feetToMeters(aircraft.altitudeFt),
                        }
                      : null,
                  vnav: aircraft ? vnav : null,
                  measure: (text) => overlay.measure(text, scene.built),
                  covered: coveredBoxes(frame.width, frame.height),
                })
              : EMPTY_PICTURE;
            overlay.draw(picture, scene.built);
          },
          remove() {
            overlay.remove();
            map = null;
          },
        },
        camera: {
          bearing(sample: MapSample) {
            track = viewTrack(sample);
            return viewBearing(view, track);
          },
          step(frame, first) {
            placed = true;
            lookAtAircraft(frame);
            const zoom = first ? FOLLOW_ZOOM_3D : on.getZoom();
            return {
              center: [frame.position.lon, frame.position.lat],
              bearing: frame.bearing,
              elevation: elevationFor(zoom, frame.position.lat),
              ...(first ? { zoom, pitch: viewPitch(view) } : {}),
            };
          },
          pixelsPerFoot() {
            const { latitude, exaggeration, pixel } = camera(on);
            const zPerMeter = mercatorPerMeter(latitude) * exaggeration;
            return feetToMeters(feet(1)) * pixelsPerMeterUp({ zPerMeter, pixel }, on.getPitch());
          },
        },
      };
    },
    setPath(next, built) {
      if (next !== path || !layerInput) {
        path = next;
        layerInput = {
          mesh: pathMesh(next?.sections ?? []),
          color: parseHex(built.theme.avAdvisory),
        };
      } else {
        layerInput = { ...layerInput, color: parseHex(built.theme.avAdvisory) };
      }
      settle();
      showRoute();
      map?.triggerRepaint();
    },
    setVnav(next) {
      vnav = next;
    },
    setView(next) {
      view = next;
      if (!map) return;
      if (aircraft) lookAtAircraft(aircraft);
      map.jumpTo({
        ...(aircraft ? { center: [aircraft.position.lon, aircraft.position.lat] } : {}),
        ...(track === null ? {} : { bearing: viewBearing(view, track) }),
        pitch: viewPitch(view),
        elevation: elevationFor(map.getZoom(), aircraft?.position.lat ?? map.getCenter().lat),
      });
    },
  };
}
