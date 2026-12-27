import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CustomLayerInterface } from 'maplibre-gl';
import { feet, geoPoint, type GeoPoint } from '@remote-cockpit/domain';
import { resolveTheme } from '@remote-cockpit/ui';
import { startFollowLoop } from '../map/follow-loop';
import { keepLayersOnTop, type FollowCamera, type MapOverlay } from '../map/map-extension';
import { cameraOptions, pitchOptions, readCamera } from '../map/map-options';
import type { MapViewProps } from '../map/map-view-props';
import { detectUserMoves } from '../map/user-moved';
import { FOLLOW_ZOOM_AIRBORNE, FOLLOW_ZOOM_GROUND, MAX_PITCH_3D } from '../models/map-camera';
import { ALL_LAYERS_VISIBLE } from '../models/map-layers';
import { ownshipFrame, type MapSample } from '../models/ownship-frame';

const point = (lat: number, lon: number): GeoPoint => {
  const result = geoPoint(lat, lon);
  if (!result.ok) throw new Error('invalid test point');
  return result.value;
};

const parked: MapSample = {
  position: point(49, 2.5),
  heading: 268,
  track: 271,
  groundSpeed: 0,
  onGround: true,
  altitudeFt: feet(392),
  receivedAt: 1_000,
};

/** The handlers a module registered with `map.on`, by event name. */
function listeners() {
  const handlers = new Map<string, (event: object) => void>();
  const on = vi.fn().mockImplementation((name: string, handler: (event: object) => void) => {
    handlers.set(name, handler);
  });
  return { on, fire: (name: string, event: object = {}) => handlers.get(name)?.(event) };
}

describe('camera options', () => {
  const camera = { center: point(49, 2.5), zoom: 12, bearing: 90, pitch: 45 };

  it('restores the camera it reads, tilt included', () => {
    const map = {
      getCenter: vi.fn().mockReturnValue({ lng: 2.5, lat: 49 }),
      getZoom: () => 12,
      getBearing: () => 90,
      getPitch: () => 45,
    };
    expect(readCamera(map)).toEqual(camera);
    expect(cameraOptions(camera)).toEqual({ center: [2.5, 49], zoom: 12, bearing: 90, pitch: 45 });
  });

  it('starts on the flat world view with nothing remembered', () => {
    expect(cameraOptions(null)).toEqual({ center: [0, 20], zoom: 2, bearing: 0, pitch: 0 });
  });

  it('keeps the map flat unless a page asks for tilt', () => {
    expect(pitchOptions()).toEqual({ maxPitch: 0, pitchWithRotate: false });
    expect(pitchOptions(MAX_PITCH_3D)).toEqual({ maxPitch: 60, pitchWithRotate: true });
  });
});

describe('own-ship frame', () => {
  it('dead-reckons a moving aircraft from the time its sample arrived', () => {
    const moving = { ...parked, track: 90, groundSpeed: 100 };
    const view = { orientation: 'trackUp', follow: true } as const;
    const atOnce = ownshipFrame(moving, view, 1_000);
    const later = ownshipFrame(moving, view, 1_500);
    expect(atOnce.position.lon).toBeCloseTo(2.5, 6);
    expect(later.position.lon).toBeGreaterThan(atOnce.position.lon);
    expect(later.vectorEnd?.lon).toBeGreaterThan(later.position.lon);
    expect(later).toMatchObject({ heading: 268, bearing: 90, follow: true });
  });

  it('has no track vector when parked, and north-up leaves the map unturned', () => {
    const frame = ownshipFrame(parked, { orientation: 'northUp', follow: false }, 1_000);
    expect(frame).toMatchObject({ vectorEnd: null, bearing: 0, follow: false });
  });
});

describe('user moves', () => {
  const pointer = (type: string, x: number, y = 0) =>
    new MouseEvent(type, { clientX: x, clientY: y, bubbles: true });

  function setUp() {
    const canvas = document.createElement('div');
    const { on, fire } = listeners();
    const onUserMoved = vi.fn();
    const stop = detectUserMoves({ on, getCanvasContainer: () => canvas }, onUserMoved);
    return { canvas, fire, onUserMoved, stop };
  }

  it('reports a drag once, but neither a tap nor a hover', () => {
    const { canvas, onUserMoved } = setUp();
    canvas.dispatchEvent(pointer('pointermove', 50));
    canvas.dispatchEvent(pointer('pointerdown', 100));
    canvas.dispatchEvent(pointer('pointermove', 105));
    window.dispatchEvent(pointer('pointerup', 105));
    canvas.dispatchEvent(pointer('pointermove', 200));
    expect(onUserMoved).not.toHaveBeenCalled();

    canvas.dispatchEvent(pointer('pointerdown', 100));
    canvas.dispatchEvent(pointer('pointermove', 106));
    canvas.dispatchEvent(pointer('pointermove', 150));
    expect(onUserMoved).toHaveBeenCalledOnce();
  });

  it("reports the pilot's rotation, not the follow loop's", () => {
    const { fire, onUserMoved } = setUp();
    fire('rotatestart');
    expect(onUserMoved).not.toHaveBeenCalled();
    fire('rotatestart', { originalEvent: new MouseEvent('mousemove') });
    expect(onUserMoved).toHaveBeenCalledOnce();
  });

  it('stops listening', () => {
    const { canvas, onUserMoved, stop } = setUp();
    stop();
    canvas.dispatchEvent(pointer('pointerdown', 100));
    canvas.dispatchEvent(pointer('pointermove', 200));
    expect(onUserMoved).not.toHaveBeenCalled();
  });
});

describe('custom layers', () => {
  const layer = (id: string): CustomLayerInterface => ({ id, type: 'custom', render: vi.fn() });

  function setUp(order: string[]) {
    const { on, fire } = listeners();
    const map = {
      on,
      getLayer: vi.fn().mockImplementation((id: string) => order.includes(id)),
      addLayer: vi.fn().mockImplementation(({ id }: { id: string }) => order.push(id)),
      moveLayer: vi.fn().mockImplementation((id: string) => {
        order.splice(order.indexOf(id), 1);
        order.push(id);
      }),
      getLayersOrder: () => order,
    };
    keepLayersOnTop(map, [layer('curtain'), layer('gates')]);
    return { map, load: () => fire('style.load') };
  }

  it('adds them above the style, and again after a rebuild dropped them', () => {
    const order = ['background', 'route'];
    const { load } = setUp(order);
    load();
    expect(order).toEqual(['background', 'route', 'curtain', 'gates']);
    order.splice(0, order.length, 'background');
    load();
    expect(order).toEqual(['background', 'curtain', 'gates']);
  });

  it('lifts them back over layers a restyle added, and otherwise leaves the order alone', () => {
    const order = ['background', 'curtain', 'gates', 'traffic'];
    const { map, load } = setUp(order);
    load();
    expect(order).toEqual(['background', 'traffic', 'curtain', 'gates']);
    map.moveLayer.mockClear();
    load();
    expect(map.moveLayer).not.toHaveBeenCalled();
  });
});

describe('follow loop', () => {
  const built = resolveTheme({ kind: 'preset', id: 'dark' });
  const base: Omit<MapViewProps, 'ref'> = {
    sources: [],
    built,
    airport: null,
    route: null,
    flightPlan: null,
    coverage: null,
    visibility: ALL_LAYERS_VISIBLE,
    traffic: null,
    sample: null,
    orientation: 'northUp',
    follow: true,
    initialCamera: null,
    onCameraChange: vi.fn(),
    onUserMoved: vi.fn(),
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function setUp(
    props: Partial<typeof base>,
    extra: { camera?: FollowCamera; outdated?: () => boolean } = {},
  ) {
    const latest = { current: { ...base, ...props } };
    const { on, fire } = listeners();
    const jumpTo = vi.fn().mockImplementation(() => {
      fire('render');
    });
    const draw = vi.fn<MapOverlay['draw']>();
    const remove = vi.fn();
    const project = vi.fn().mockImplementation(([lon, lat]: [number, number]) => ({
      x: lon * 100_000,
      y: -lat * 100_000,
    }));
    const { camera, ...overlay } = extra;
    const loop = startFollowLoop(
      { on, project, jumpTo, getSource: vi.fn() },
      latest,
      { draw, remove, ...overlay },
      camera,
    );
    return { latest, jumpTo, draw, remove, loop, tick: () => vi.advanceTimersByTime(500) };
  }

  it('zooms in on the aircraft once, then keeps the zoom and never sets the tilt', () => {
    const { latest, jumpTo, tick } = setUp({ sample: parked });
    tick();
    expect(jumpTo).toHaveBeenLastCalledWith({
      center: [2.5, 49],
      bearing: 0,
      zoom: FOLLOW_ZOOM_GROUND,
    });
    latest.current = { ...latest.current, sample: { ...parked, position: point(49.1, 2.5) } };
    tick();
    expect(jumpTo).toHaveBeenLastCalledWith({ center: [2.5, 49.1], bearing: 0 });
  });

  it('uses the terminal-area zoom in flight, and a remembered zoom over both', () => {
    const airborne = { ...parked, onGround: false };
    const first = setUp({ sample: airborne });
    first.tick();
    expect(first.jumpTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ zoom: FOLLOW_ZOOM_AIRBORNE }),
    );
    const initialCamera = { center: point(49, 2.5), zoom: 9, bearing: 0, pitch: 0 };
    const again = setUp({ sample: airborne, initialCamera });
    again.tick();
    expect(again.jumpTo).toHaveBeenLastCalledWith({ center: [2.5, 49], bearing: 0 });
  });

  it('draws nothing more while the aircraft is parked', () => {
    const { jumpTo, draw, tick } = setUp({ sample: parked });
    for (let i = 0; i < 10; i += 1) tick();
    expect(jumpTo).toHaveBeenCalledOnce();
    expect(draw).toHaveBeenCalledOnce();
  });

  it('moves only the overlay when not following', () => {
    const { jumpTo, draw, tick } = setUp({ sample: parked, follow: false });
    tick();
    expect(jumpTo).not.toHaveBeenCalled();
    expect(draw.mock.lastCall?.[0].aircraft).toMatchObject({ position: parked.position });
  });

  it('clears the overlay once when there is no position', () => {
    const { draw, tick } = setUp({});
    for (let i = 0; i < 4; i += 1) tick();
    expect(draw).toHaveBeenCalledOnce();
    expect(draw.mock.lastCall?.[0].aircraft).toBeNull();
  });

  it("leaves the camera to a 3D view's own, which also sees a climb", () => {
    const step = vi.fn<FollowCamera['step']>().mockReturnValue({ pitch: 60 });
    const camera = { bearing: () => 42, step, pixelsPerFoot: () => 0.1 };
    const { latest, jumpTo, tick } = setUp({ sample: parked }, { camera });
    tick();
    expect(step).toHaveBeenLastCalledWith(expect.objectContaining({ bearing: 42 }), true);
    expect(jumpTo).toHaveBeenLastCalledWith({ pitch: 60 });
    tick();
    expect(step).toHaveBeenCalledOnce();
    latest.current = { ...latest.current, sample: { ...parked, altitudeFt: feet(500) } };
    tick();
    expect(step).toHaveBeenLastCalledWith(expect.objectContaining({ altitudeFt: 500 }), false);
  });

  it('redraws an outdated overlay without a map frame', () => {
    const outdated = vi.fn().mockReturnValue(false);
    const { jumpTo, draw, tick } = setUp({ sample: parked }, { outdated });
    tick();
    tick();
    expect(draw).toHaveBeenCalledOnce();
    outdated.mockReturnValueOnce(true);
    tick();
    tick();
    expect(draw).toHaveBeenCalledTimes(2);
    expect(jumpTo).toHaveBeenCalledOnce();
  });

  it('stops: no more frames, overlay removed', () => {
    const { jumpTo, remove, loop, tick } = setUp({ sample: parked });
    loop.stop();
    tick();
    expect(jumpTo).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledOnce();
  });
});
