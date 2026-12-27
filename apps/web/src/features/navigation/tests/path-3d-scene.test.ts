import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LngLat, type CustomRenderMethodInput, type Map as MapLibreMap } from 'maplibre-gl';
import { feet, feetToMeters, meters } from '@remote-cockpit/domain';
import { resolveTheme } from '@remote-cockpit/ui';
import type { MapAdditions, OverlayScene } from '../map/map-extension';
import { createPath3dScene, type Path3dSceneOptions, type SceneMap } from '../map/path-3d-scene';
import { ALL_LAYERS_VISIBLE } from '../models/map-layers';
import { FLOATS_PER_VERTEX } from '../models/path-3d-mesh';
import { buildPath3d } from '../models/path-3d';
import type { MapSample } from '../models/ownship-frame';
import { frameOf, planOf, profileOf } from './scene-fixtures';

/** Counts what the layer does with WebGL; the drawing itself is checked in the browser. */
class FakeGl {
  static drawn: number[] = [];
  static uploads = 0;
  static deleted = 0;
  readonly VERTEX_SHADER = 1;
  readonly FRAGMENT_SHADER = 2;
  createProgram = () => ({});
  createShader = () => ({});
  shaderSource = vi.fn();
  compileShader = vi.fn();
  attachShader = vi.fn();
  deleteShader = vi.fn();
  linkProgram = vi.fn();
  getProgramParameter = () => true;
  isProgram = () => true;
  deleteProgram = () => {
    FakeGl.deleted += 1;
  };
  createVertexArray = () => ({});
  createBuffer = () => ({});
  deleteVertexArray = vi.fn();
  deleteBuffer = vi.fn();
  bindVertexArray = vi.fn();
  bindBuffer = vi.fn();
  bufferData = () => {
    FakeGl.uploads += 1;
  };
  getAttribLocation = () => 0;
  enableVertexAttribArray = vi.fn();
  vertexAttribPointer = vi.fn();
  getUniformLocation = () => ({});
  useProgram = vi.fn();
  disable = vi.fn();
  depthMask = vi.fn();
  uniform1f = vi.fn();
  uniform1i = vi.fn();
  uniform2f = vi.fn();
  uniform3f = vi.fn();
  uniformMatrix4fv = vi.fn();
  drawArrays = (_mode: number, _first: number, count: number) => {
    FakeGl.drawn.push(count);
  };
}

const dark = resolveTheme({ kind: 'preset', id: 'dark' });
const day = resolveTheme({ kind: 'preset', id: 'day' });
const plan = planOf(
  { ident: 'ORIG', at: [45, 0] },
  { ident: 'MID', at: [45, 4] },
  { ident: 'DEST', at: [45, 8], segment: 'destination' },
);
const path = buildPath3d(plan, profileOf(plan));
const FL350 = feet(35_000);

const sample: MapSample = {
  position: { lat: 45, lon: 4 },
  heading: 95,
  track: 90,
  groundSpeed: 450,
  onGround: false,
  altitudeFt: FL350,
  receivedAt: 0,
};
const vnav = {
  pathAltitude: feetToMeters(feet(34_000)),
  distanceNm: 170,
  label: '+1 000 ft HIGH',
  caution: true,
};

/** A map that keeps the camera it is given, like MapLibre with the scene's update hook. */
function fakeMap() {
  const container = document.createElement('div');
  Object.defineProperties(container, {
    clientWidth: { value: 1_000 },
    clientHeight: { value: 600 },
  });
  const camera = { center: new LngLat(0, 20), zoom: 2, bearing: 0, pitch: 0, elevation: 0 };
  let update: Parameters<MapLibreMap['setTransformCameraUpdate']>[0] = null;
  const jumpTo = vi
    .fn()
    .mockImplementation(({ center, ...to }: { center?: [number, number]; zoom?: number }) => {
      Object.assign(camera, to, center ? { center: new LngLat(center[0], center[1]) } : {});
    });
  /** The terrain of the style, and its true height everywhere. */
  const ground: { terrain: { source: string; exaggeration?: number } | null; height: number } = {
    terrain: null,
    height: 0,
  };
  const handlers = new Map<string, () => void>();
  const map = {
    getCenter: () => camera.center,
    getCenterElevation: () => camera.elevation,
    getContainer: () => container,
    getPitch: () => camera.pitch,
    getTerrain: () => ground.terrain,
    getZoom: () => camera.zoom,
    jumpTo,
    on: vi.fn().mockImplementation((event: string, handler: () => void) => {
      handlers.set(event, handler);
    }),
    queryTerrainElevation: () =>
      ground.terrain && ground.height * (ground.terrain.exaggeration ?? 1),
    setCenterClampedToGround: vi.fn(),
    setCenterElevation: vi.fn().mockImplementation((elevation: number) => {
      camera.elevation = elevation;
    }),
    setTerrain: vi.fn().mockImplementation((terrain: typeof ground.terrain) => {
      ground.terrain = terrain;
    }),
    setTransformCameraUpdate: vi.fn().mockImplementation((fn: typeof update) => {
      update = fn;
    }),
    triggerRepaint: vi.fn(),
  } satisfies SceneMap;
  const fire = (event: string) => handlers.get(event)?.();
  return { map, camera, container, ground, fire, cameraUpdate: () => update };
}

const gl = () => new WebGL2RenderingContext();

function renderInput(matrix: ArrayLike<number>): CustomRenderMethodInput {
  const mainMatrix = Float64Array.from(matrix);
  return {
    farZ: 1,
    nearZ: 0,
    fov: 0.6,
    modelViewProjectionMatrix: mainMatrix,
    projectionMatrix: mainMatrix,
    shaderData: { variantName: 'mercator', vertexShaderPrelude: '', define: '' },
    getProjectionData: vi.fn(),
    defaultProjectionData: {
      mainMatrix,
      fallbackMatrix: mainMatrix,
      tileMercatorCoords: [0, 0, 1, 1],
      clippingPlane: [0, 0, 0, 0],
      projectionTransition: 0,
      tileOrigin: [0, 0, 0, 0],
      tileOriginPosition: [0, 0],
      clipAntimeridian: false,
    },
  };
}
/** The layer takes the map but does not use it. */
const noMap = vi.fn<() => MapLibreMap>();

function setUp(options: Partial<Path3dSceneOptions> = {}) {
  const onExaggeration = vi.fn();
  const scene = createPath3dScene({
    view: 'behind',
    restored: false,
    lookAt: meters(0),
    onExaggeration,
    ...options,
  });
  const fake = fakeMap();
  return { scene, onExaggeration, ...fake, attach: () => scene.extend(fake.map) };
}

const layerOf = (additions: MapAdditions) => {
  const [layer] = additions.layers;
  if (!layer) throw new Error('no layer');
  return layer;
};
const overlayScene = (built = dark): OverlayScene => ({
  aircraft: {
    position: sample.position,
    vectorEnd: null,
    heading: sample.heading,
    bearing: 90,
    follow: true,
    altitudeFt: FL350,
    track: 90,
  },
  built,
  visibility: ALL_LAYERS_VISIBLE,
});

/** A 2D context that records the text it draws, with its colour. */
function recordText() {
  const drawn: { text: string; color: string }[] = [];
  const context = {
    measureText: (text: string) => ({ width: text.length * 7 }),
    fillStyle: '',
    fillText(text: string) {
      drawn.push({ text, color: this.fillStyle });
    },
  };
  const noop = vi.fn();
  const ctx = new Proxy(context, {
    get(target, key): unknown {
      return Reflect.get(target, key) ?? noop;
    },
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    vi.fn().mockReturnValue(ctx),
  );
  return drawn;
}

beforeEach(() => {
  FakeGl.drawn = [];
  FakeGl.uploads = 0;
  FakeGl.deleted = 0;
  vi.stubGlobal('WebGL2RenderingContext', FakeGl);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('3D path scene: camera', () => {
  it('shows the whole route until there is an aircraft to follow', () => {
    const { scene, map, attach } = setUp();
    attach();
    expect(map.jumpTo).not.toHaveBeenCalled();
    scene.setPath(path, dark);
    expect(map.jumpTo).toHaveBeenCalledOnce();
    expect(map.jumpTo.mock.lastCall?.[0]).toMatchObject({ pitch: 60 });
    scene.setPath(path, day);
    expect(map.jumpTo).toHaveBeenCalledOnce();
  });

  it('leaves a remembered camera alone', () => {
    const { scene, map, attach } = setUp({ restored: true });
    attach();
    scene.setPath(path, dark);
    expect(map.jumpTo).not.toHaveBeenCalled();
  });

  it('follows the aircraft at its altitude, with the tilt set once', () => {
    const { scene, attach } = setUp();
    const { camera } = attach();
    scene.setPath(path, dark);
    const frame = { ...overlayScene().aircraft, bearing: camera?.bearing(sample) ?? 0 };
    if (!frame.position) throw new Error('no frame');
    const step = (first: boolean) =>
      camera?.step(
        {
          position: sample.position,
          vectorEnd: null,
          heading: 95,
          follow: true,
          altitudeFt: FL350,
          bearing: frame.bearing,
        },
        first,
      );
    expect(step(true)).toMatchObject({ center: [4, 45], bearing: 90, pitch: 60, zoom: 10 });
    expect(step(true)?.elevation).toBeCloseTo(feetToMeters(FL350), 6);
    expect(step(false)).not.toHaveProperty('pitch');
    expect(step(false)).not.toHaveProperty('zoom');
  });

  it('settles one vertical scale for every camera change, and says so', () => {
    const { attach, scene, onExaggeration, cameraUpdate } = setUp({ lookAt: meters(10_000) });
    attach();
    scene.setPath(path, dark);
    const at = (zoom: number) =>
      cameraUpdate()?.({
        zoom,
        center: new LngLat(0, 45),
        bearing: 0,
        pitch: 60,
        roll: 0,
        elevation: 0,
      }).elevation;
    expect(at(12)).toBe(10_000);
    expect(onExaggeration).toHaveBeenLastCalledWith(1);
    expect(at(3)).toBe(200_000);
    expect(onExaggeration).toHaveBeenLastCalledWith(20);
  });

  it('turns to another view, on the aircraft', () => {
    const { attach, scene, map } = setUp();
    const { camera, overlay } = attach();
    camera?.bearing(sample);
    overlay.draw(overlayScene());
    scene.setView('side');
    expect(map.jumpTo.mock.lastCall?.[0]).toMatchObject({ center: [4, 45], bearing: 0, pitch: 60 });
    scene.setView('top');
    expect(map.jumpTo.mock.lastCall?.[0]).toMatchObject({ bearing: 90, pitch: 0 });
    // From straight above a climb does not move the aircraft on screen.
    expect(camera?.pixelsPerFoot()).toBeCloseTo(0, 12);
    scene.setView('behind');
    expect(camera?.pixelsPerFoot()).toBeGreaterThan(0);
  });
});

describe('3D path scene: drawing', () => {
  const { matrix } = frameOf({ center: [45, 4], zoom: 6 });

  it('uploads the path once, draws it on every frame, and survives a style rebuild', () => {
    const { attach, scene, map } = setUp({ restored: true });
    const layer = layerOf(attach());
    map.jumpTo({ center: [4, 45], zoom: 6 });
    scene.setPath(path, dark);
    expect(map.triggerRepaint).toHaveBeenCalledOnce();
    const context = gl();
    const real = noMap();
    layer.onAdd?.(real, context);
    layer.render(context, renderInput(matrix));
    layer.render(context, renderInput(matrix));
    expect(FakeGl.uploads).toBe(2); // curtain and ribbon
    expect(FakeGl.drawn).toHaveLength(4);
    expect(FakeGl.drawn[0]).toBeGreaterThan(FLOATS_PER_VERTEX);
    // Another theme changes the colour only.
    scene.setPath(path, day);
    layer.render(context, renderInput(matrix));
    expect(FakeGl.uploads).toBe(2);
    // MapLibre adds the layer again without removing it first.
    layer.onAdd?.(real, context);
    expect(FakeGl.deleted).toBe(1);
    layer.render(context, renderInput(matrix));
    expect(FakeGl.uploads).toBe(4);
    layer.onRemove?.(real, context);
    expect(FakeGl.deleted).toBe(2);
  });

  it('draws nothing without a path', () => {
    const { attach, scene } = setUp();
    const layer = layerOf(attach());
    scene.setPath(null, dark);
    const context = gl();
    layer.onAdd?.(noMap(), context);
    layer.render(context, renderInput(matrix));
    expect(FakeGl.drawn).toEqual([]);
  });

  it('names the points and the deviation in theme colours, once per change', () => {
    const drawn = recordText();
    const { attach, scene, map, container } = setUp({ restored: true });
    const additions = attach();
    const layer = layerOf(additions);
    map.jumpTo({ center: [4, 45], zoom: 6 });
    scene.setPath(path, dark);
    additions.overlay.draw(overlayScene());
    expect(drawn).toEqual([]); // no frame of the map yet

    scene.setVnav(vnav);
    expect(additions.overlay.outdated?.()).toBe(true);
    layer.render(gl(), renderInput(matrix));
    additions.overlay.draw(overlayScene());
    expect(drawn).toContainEqual({ text: '+1 000 ft HIGH', color: dark.theme.avCaution });
    expect(drawn).toContainEqual({ text: 'T/D FL350', color: dark.theme.avAdvisory });
    expect(additions.overlay.outdated?.()).toBe(false);
    scene.setVnav({ ...vnav });
    expect(additions.overlay.outdated?.()).toBe(false);

    expect(container.querySelector('canvas')).not.toBeNull();
    additions.overlay.remove();
    expect(container.querySelector('canvas')).toBeNull();
  });
});

describe('3D path scene: terrain', () => {
  const follow = (altitudeFt = FL350) => ({
    position: sample.position,
    vectorEnd: null,
    heading: 95,
    follow: true,
    altitudeFt,
    bearing: 90,
  });

  it('stretches the terrain with the one scale: after a new style and after a camera change', () => {
    const { attach, scene, map, ground, fire } = setUp({ restored: true });
    attach();
    scene.setPath(path, dark);
    expect(map.setTerrain).not.toHaveBeenCalled();
    ground.terrain = { source: 'terrain', exaggeration: 1 };
    fire('style.load');
    expect(scene.exaggeration()).toBe(20);
    expect(map.setTerrain).toHaveBeenLastCalledWith({ source: 'terrain', exaggeration: 20 });
    fire('move');
    fire('style.load');
    expect(map.setTerrain).toHaveBeenCalledOnce();
  });

  it('leaves room for ground higher than the path, once it is known', () => {
    const { attach, scene, map, ground, fire, onExaggeration } = setUp({ restored: true });
    attach();
    map.jumpTo({ center: [4, 45], zoom: 9 });
    scene.setPath(null, dark);
    const without = scene.exaggeration();
    ground.terrain = { source: 'terrain', exaggeration: without };
    ground.height = 4_600;
    fire('idle');
    expect(scene.exaggeration()).toBeLessThan(without);
    expect(ground.terrain.exaggeration).toBe(scene.exaggeration());
    const calls = onExaggeration.mock.calls.length;
    fire('idle');
    expect(onExaggeration).toHaveBeenCalledTimes(calls);
    // Switched off: flat again.
    ground.terrain = null;
    fire('idle');
    expect(scene.exaggeration()).toBe(without);
  });

  it('moves a camera that the terrain loaded around, once', () => {
    const { attach, map, ground, fire } = setUp({ restored: true });
    const layer = layerOf(attach());
    map.jumpTo({ center: [4, 45], zoom: 13 });
    const { matrix } = frameOf({ center: [45, 4], zoom: 13 });
    ground.terrain = { source: 'terrain', exaggeration: 1 };
    ground.height = 2_000;
    fire('idle');
    // The camera of this frame is some 3 000 m up.
    layer.render(gl(), renderInput(matrix));
    map.jumpTo.mockClear();
    fire('idle');
    expect(map.jumpTo).not.toHaveBeenCalled();
    ground.height = 9_000;
    fire('idle');
    expect(map.jumpTo).toHaveBeenCalledOnce();
  });

  it('takes the view back after a mountain lifted the camera, unless the pilot changed it', () => {
    const { attach, camera, fire } = setUp();
    const { camera: following } = attach();
    const step = (first = false) => {
      const to = following?.step(follow(), first);
      Object.assign(camera, { zoom: to?.zoom ?? camera.zoom, pitch: to?.pitch ?? camera.pitch });
      return to;
    };
    const lift = () => {
      Object.assign(camera, { zoom: 9.4, pitch: 35 });
    };
    step(true);
    lift();
    fire('moveend');
    expect(step()).toMatchObject({ zoom: 10, pitch: 60 });
    lift();
    fire('moveend');
    // The pilot zooms from there: that is the view to keep.
    camera.zoom = 11;
    fire('moveend');
    expect(step()).not.toHaveProperty('zoom');
    expect(camera).toMatchObject({ zoom: 11, pitch: 35 });
  });
});
