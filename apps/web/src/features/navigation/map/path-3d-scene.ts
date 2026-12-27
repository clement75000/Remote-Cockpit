import type { Map as MapLibreMap } from 'maplibre-gl';
import { feet, feetToMeters, meters, type Meters } from '@remote-cockpit/domain';
import { parseHex, type BuiltTheme } from '@remote-cockpit/ui';
import { cameraPoint, type SceneFrame } from '../models/scene-projection';
import type { OwnshipFrame } from '../models/map-redraw';
import type { MapSample } from '../models/ownship-frame';
import { fromMercator, mercatorPerMeter, mercatorPerPixel, toMercator } from '../models/mercator';
import { highestGround, type GroundHeight } from '../models/ground';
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
  | 'getTerrain'
  | 'getZoom'
  | 'jumpTo'
  | 'on'
  | 'queryTerrainElevation'
  | 'setCenterClampedToGround'
  | 'setCenterElevation'
  | 'setTerrain'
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
  /** The vertical scale now, for the terrain of a new style (`MapTerrain`). */
  readonly exaggeration: () => number;
  /** The path, or its colours, changed: redraws it in place. */
  setPath(path: Path3d | null, built: BuiltTheme): void;
  /** Where VNAV sees the aircraft: drawn with the next frame of the follow loop. */
  setVnav(vnav: VnavMark | null): void;
  /** Looks at the path another way, centred on the aircraft. */
  setView(view: View3d): void;
}

/** Without a path the scale still needs a height to fit. */
const MIN_TOP = feetToMeters(feet(1_000));

/** Under the map's controls: the scale and notices, the keys at the right edge, the credits. */
const coveredBoxes = (width: number, height: number, terrain: boolean): Box[] => [
  { x: 0, y: 0, width: 210, height: terrain ? 60 : 40 },
  { x: width - 92, y: 0, width: 92, height },
  terrain
    ? { x: width - 480, y: height - 36, width: 480, height: 36 }
    : { x: width - 290, y: height - 36, width: 290, height: 36 },
];

interface CameraHold {
  readonly zoom: number;
  readonly pitch: number;
}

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
  /** The highest ground around, once its tiles are here: it may reach above the path. */
  let summit = meters(0);
  /** The camera the follow loop asked for, and what the map made of it (see `heldCamera`). */
  let asked: CameraHold | null = null;
  let given: CameraHold | null = null;
  let stepping = false;

  const viewportHeight = () => map?.getContainer().clientHeight ?? 1;

  /** Height of the point the camera looks at, as drawn: settles the factor for the view first. */
  const elevationFor = (zoom: number, latitude: number): number => {
    const top = meters(Math.max(MIN_TOP, path?.top ?? 0, summit));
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

  /**
   * The terrain in the style stretched by the same factor as everything else. Set on the map: a new
   * style for each step would build the whole map again. A style carries the factor of its time, so
   * this runs after each one, and after each camera change, before the frame is drawn.
   */
  const stretchTerrain = () => {
    if (!map || factor === null) return;
    const terrain = map.getTerrain();
    if (!terrain) return;
    if (terrain.exaggeration !== factor) map.setTerrain({ ...terrain, exaggeration: factor });
  };

  /** Height of the ground as the map draws it; `null` when it is flat. */
  const groundOf = (on: SceneMap): GroundHeight | null => {
    const terrain = on.getTerrain();
    if (!terrain) return null;
    return (at) => {
      const { lat, lon } = fromMercator(at);
      return meters((on.queryTerrainElevation([lon, lat]) ?? 0) / (terrain.exaggeration ?? 1));
    };
  };

  /** For changes that move the scale but not the camera: another path, another map size. */
  const settle = () => {
    if (!map) return;
    const elevation = elevationFor(map.getZoom(), map.getCenter().lat);
    if (Math.abs(elevation - map.getCenterElevation()) > 1) map.setCenterElevation(elevation);
    stretchTerrain();
  };

  /** The map is at rest and its tiles are here: the ground is known. Repeats only for a change. */
  const lookAround = (on: SceneMap, frame: SceneFrame | null) => {
    const ground = groundOf(on);
    const center = on.getCenter();
    const box = on.getContainer();
    const reach = Math.max(box.clientWidth, box.clientHeight) * mercatorPerPixel(on.getZoom());
    const highest = ground
      ? highestGround(toMercator({ lat: center.lat, lon: center.lng }), reach, ground)
      : meters(0);
    if (highest !== summit) {
      summit = highest;
      settle();
    }
    // MapLibre keeps a moving camera out of the terrain, but not one that the terrain loads around.
    if (!ground || !frame) return;
    const eye = cameraPoint(frame);
    if (eye.altitude + 1 >= ground(eye)) return;
    const held = heldCamera(on);
    stepping = true;
    on.jumpTo(held);
  };

  /**
   * Zoom and tilt for a follow step. Where MapLibre had to lift the camera over a mountain, it is
   * asked again for the camera from before, so that the view comes back behind the mountain. A
   * camera the pilot changed since is the one to keep.
   */
  const heldCamera = (on: SceneMap): Partial<CameraHold> => {
    const now = { zoom: on.getZoom(), pitch: on.getPitch() };
    if (!asked || now.zoom !== given?.zoom || now.pitch !== given.pitch) asked = now;
    return asked.zoom === now.zoom && asked.pitch === now.pitch ? {} : asked;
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
      terrain: on.getTerrain() !== null,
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
    exaggeration: () => factor ?? 1,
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
      on.on('style.load', stretchTerrain);
      on.on('move', stretchTerrain);
      on.on('moveend', () => {
        if (stepping) given = { zoom: on.getZoom(), pitch: on.getPitch() };
        stepping = false;
      });
      on.on('idle', () => {
        lookAround(on, layer.frame());
      });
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
            const ground = groundOf(on);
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
                  ground,
                  measure: (text) => overlay.measure(text, scene.built),
                  covered: coveredBoxes(frame.width, frame.height, ground !== null),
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
            const held = first ? { zoom: FOLLOW_ZOOM_3D, pitch: viewPitch(view) } : heldCamera(on);
            if (first) asked = { zoom: FOLLOW_ZOOM_3D, pitch: viewPitch(view) };
            stepping = true;
            const zoom = held.zoom ?? on.getZoom();
            return {
              center: [frame.position.lon, frame.position.lat],
              bearing: frame.bearing,
              elevation: elevationFor(zoom, frame.position.lat),
              ...held,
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
      const { zoom = map.getZoom() } = heldCamera(map);
      asked = { zoom, pitch: viewPitch(view) };
      stepping = true;
      map.jumpTo({
        ...asked,
        ...(aircraft ? { center: [aircraft.position.lon, aircraft.position.lat] } : {}),
        ...(track === null ? {} : { bearing: viewBearing(view, track) }),
        elevation: elevationFor(zoom, aircraft?.position.lat ?? map.getCenter().lat),
      });
    },
  };
}
