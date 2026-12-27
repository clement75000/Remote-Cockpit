import { describe, expect, it } from 'vitest';
import { feet, feetToMeters, meters } from '@remote-cockpit/domain';
import { overlaps, placeLabels } from '../models/label-layout';
import { toMercator } from '../models/mercator';
import { buildPath3d } from '../models/path-3d';
import { path3dPicture, pixelsPerMeterUp, type PictureInput } from '../models/path-3d-picture';
import {
  cameraPoint,
  depthNearer,
  meshMatrix,
  pixelAt,
  projectPoint,
  projectSegment,
} from '../models/scene-projection';
import { frameOf, planOf, profileOf, type TestCamera } from './scene-fixtures';

const altitude = (ft: number) => feetToMeters(feet(ft));

describe('scene projection', () => {
  const here = toMercator({ lat: 45, lon: 5 });
  const frame = frameOf({ center: [45, 5] });

  it('puts what the camera looks at in the middle, higher things above it', () => {
    const ground = projectPoint(frame, { ...here, altitude: meters(0) });
    expect(ground?.x).toBeCloseTo(500, 4);
    expect(ground?.y).toBeCloseTo(300, 4);
    const above = projectPoint(frame, { ...here, altitude: meters(1_000) });
    expect(above?.x).toBeCloseTo(500, 4);
    expect(above?.y).toBeLessThan(300);
  });

  it('draws in the copy of the world the map shows', () => {
    const east = frameOf({ center: [0, 179.9] });
    const west = toMercator({ lat: 0, lon: -179.9 });
    expect(projectPoint(east, { ...west, altitude: meters(0) })?.x).toBeGreaterThan(500);
  });

  it('has no place for a point behind the camera, and cuts a line that reaches it', () => {
    const behind = { ...toMercator({ lat: 30, lon: 5 }), altitude: meters(0) };
    const ahead = { ...here, altitude: meters(0) };
    expect(projectPoint(frame, behind)).toBeNull();
    expect(projectSegment(frame, behind, behind)).toBeNull();
    const line = projectSegment(frame, behind, ahead);
    expect(line?.[1].y).toBeCloseTo(300, 4);
    expect(line?.[0].y).toBeGreaterThan(600);
  });

  it('folds the origin and height scale of a mesh into the matrix', () => {
    const m = meshMatrix(frame.matrix, here, frame.zPerMeter);
    // The origin itself, 0 m high: the middle of the map, one camera distance away.
    expect(m[12]).toBeCloseTo(0, 2);
    expect(m[13]).toBeCloseTo(0, 2);
    expect(m[15]).toBeCloseTo(900, 2);
    expect(pixelAt(frame, { ...here, altitude: meters(0) })).toBeCloseTo(frame.pixel, 12);
  });
});

describe('camera of a frame', () => {
  it('is where the geometry puts it: behind what it looks at, above it', () => {
    const at = { center: [45, 5], elevation: 2_000, exaggeration: 2 } as const;
    const middle = toMercator({ lat: 45, lon: 5 });
    const frame = frameOf(at);
    const eye = cameraPoint(frame);
    const distance = 900 * frame.pixel;
    expect(eye.x).toBeCloseTo(middle.x, 10);
    expect(eye.y - middle.y).toBeCloseTo(distance * Math.sin(Math.PI / 3), 10);
    // 2 000 m as drawn is an altitude of 1 000 m at ×2.
    expect(eye.altitude).toBeCloseTo(1_000 + distance / 2 / frame.zPerMeter, 3);
    expect(cameraPoint(frameOf({ ...at, pitch: 0 })).y).toBeCloseTo(middle.y, 10);
  });

  it('brings depth nearer by a share of the distance, tilted or not', () => {
    // MapLibre's depth: clip z = a × w + b.
    const [a, b] = [1.02, -40];
    for (const pitch of [0, 60]) {
      const matrix = [...Array.from(frameOf({ center: [45, 5], pitch }).matrix)];
      for (const column of [0, 4, 8, 12])
        matrix[column + 2] = a * (matrix[column + 3] ?? 0) + (column === 12 ? b : 0);
      const nearer = depthNearer(matrix, 0.1);
      const depth = (w: number, add = 0) => (a * w + b + add) / w;
      expect(depth(900, nearer)).toBeCloseTo(depth(810), 9);
      expect(depthNearer(matrix, 0)).toBeCloseTo(0, 9);
    }
  });
});

describe('labels', () => {
  const map = { width: 300, height: 200 };
  const label = (item: string, x: number, y: number) => ({
    item,
    at: { x, y },
    width: 60,
    height: 18,
    clear: 10,
  });

  it('never overlap: later ones move aside or are left out', () => {
    const crowd = Array.from({ length: 8 }, (_, i) => label(String(i), 150 + i, 100));
    const placed = placeLabels(crowd, [], map);
    expect(placed[0]).toMatchObject({ item: '0', box: { x: 120, y: 72 } });
    expect(placed.length).toBeGreaterThan(1);
    expect(placed.length).toBeLessThan(8);
    placed.forEach((a, i) => {
      for (const b of placed.slice(i + 1)) expect(overlaps(a.box, b.box)).toBe(false);
    });
  });

  it('stay on the map and off its controls', () => {
    const corner = { x: 0, y: 0, width: 150, height: 40 };
    expect(placeLabels([label('a', 40, 30)], [corner], map)[0]?.box.y).toBeGreaterThanOrEqual(40);
    expect(placeLabels([label('a', -200, 30)], [], map)).toEqual([]);
  });

  it('go under their point when asked', () => {
    expect(placeLabels([{ ...label('a', 150, 100), below: true }], [], map)[0]?.box.y).toBe(110);
  });
});

describe('3D picture', () => {
  const plan = planOf(
    { ident: 'ORIG', at: [45, 0] },
    { ident: 'CLB', at: [45, 1], constraints: [{ kind: 'altAtOrAbove', altitudeFt: 3_000 }] },
    { ident: 'MID', at: [45, 4] },
    // Above the cruise level: cannot be met.
    { ident: 'HIGH', at: [45, 7], constraints: [{ kind: 'altAtOrAbove', altitudeFt: 37_000 }] },
    { ident: 'DEST', at: [45, 7.4], segment: 'destination' },
  );
  const path = buildPath3d(plan, profileOf(plan));
  const [climbGate, highGate] = path.gates;

  const picture = (input: Partial<PictureInput>, camera: Partial<TestCamera> = {}) => {
    const frame = frameOf({ center: [45, 4], zoom: 6, ...camera });
    return path3dPicture(frame, {
      path,
      aircraft: null,
      vnav: null,
      ground: null,
      measure: (text) => text.length * 7,
      covered: [],
      ...input,
    });
  };
  const flying = (deviationFt: number, caution = false): Partial<PictureInput> => ({
    aircraft: {
      position: { lat: 45, lon: 4 },
      heading: 90,
      altitude: altitude(35_000 + deviationFt),
    },
    vnav: {
      pathAltitude: altitude(35_000),
      distanceNm: 169.8,
      label: 'DEV',
      caution,
    },
  });
  const texts = (p: ReturnType<typeof picture>) => p.labels.map((l) => l.text);

  it('stands T/C, T/D and BOD on poles, and shows a constraint that is not met as caution', () => {
    const p = picture({});
    expect(p.dots).toHaveLength(3);
    expect(p.lines.filter((l) => l.tone === 'advisory')).toHaveLength(3);
    expect([climbGate?.met, highGate?.met]).toEqual([true, false]);
    expect(p.shapes.map((s) => s.tone)).toEqual(['neutral', 'caution']);
  });

  it('draws a floor under its altitude and a ceiling over it', () => {
    const limits = { floor: altitude(10_000), ceiling: altitude(20_000) };
    const gates = path.gates.slice(0, 1).map((gate) => ({ ...gate, ...limits }));
    const [ceiling, floor] = picture({ path: { ...path, gates } }).shapes;
    const ys = (shape: typeof floor) => (shape?.points ?? []).map((q) => q.y);
    expect(ys(floor)[1]).toBeGreaterThan(ys(floor)[0] ?? Infinity);
    expect(ys(ceiling)[1]).toBeLessThan(ys(ceiling)[0] ?? -Infinity);
  });

  it('draws the deviation as long as the height between aircraft and path', () => {
    const camera = { zoom: 11, elevation: altitude(35_000), bearing: 0 };
    const frame = frameOf({ center: [45, 4], ...camera });
    const { lines } = picture(flying(1_200, true), camera);
    const deviation = lines.find((l) => l.tone === 'caution' && l.from.x === l.to.x);
    const length = Math.abs((deviation?.to.y ?? 0) - (deviation?.from.y ?? 0));
    const expected = altitude(1_200) * pixelsPerMeterUp(frame, 60);
    expect(length).toBeGreaterThan(5);
    expect(Math.abs(length - expected) / expected).toBeLessThan(0.05);
    // Above the path, so the line goes down from the aircraft.
    expect(deviation?.to.y).toBeGreaterThan(deviation?.from.y ?? Infinity);
  });

  it('shows no deviation without a live status', () => {
    const p = picture({ ...flying(1_200), vnav: null });
    expect(texts(p)).not.toContain('DEV');
    expect(p.shapes.some((s) => s.tone === 'aircraft')).toBe(true);
  });

  it('names what lies ahead, and only the essentials in a small map', () => {
    const wide = texts(picture(flying(0)));
    expect(wide).toEqual(expect.arrayContaining(['DEV', 'HIGH +FL370', 'DEST']));
    expect(wide.some((t) => t.startsWith('CLB'))).toBe(false);
    const phone = texts(picture(flying(0), { width: 360, height: 420, zoom: 5 }));
    expect(phone).not.toContain('DEV');
    expect(phone).not.toContain('DEST');
  });

  it('puts the deviation under an aircraft well below its path, off the line up to it', () => {
    const camera = { zoom: 10, elevation: altitude(29_000) };
    const box = picture(flying(-6_000, true), camera).labels.find((l) => l.text === 'DEV')?.box;
    expect(box?.y).toBeGreaterThan(300);
  });

  it('stands on the terrain, and flat ground at sea level changes nothing', () => {
    const lowEnds = (p: ReturnType<typeof picture>) => p.lines.map((l) => l.from.y);
    const flat = picture(flying(0));
    expect(picture({ ...flying(0), ground: () => meters(0) })).toEqual(flat);
    const hills = picture({ ...flying(0), ground: () => meters(800) });
    expect(hills.lines).toHaveLength(flat.lines.length);
    expect(lowEnds(hills)).not.toEqual(lowEnds(flat));
    const label = (p: typeof flat) => p.labels.find((l) => l.text === 'DEST')?.box.y ?? NaN;
    expect(label(hills)).toBeLessThan(label(flat));
  });

  it('hides what a mountain covers, but never the aircraft', () => {
    // Between the camera (south) and the route: far above the path.
    const wall = (p: { readonly y: number }) =>
      meters(p.y > toMercator({ lat: 44.95, lon: 0 }).y ? 30_000 : 0);
    const p = picture({ ...flying(1_200, true), ground: wall }, { bearing: 0 });
    expect(p.dots).toEqual([]);
    expect(p.shapes.every((s) => s.tone === 'aircraft')).toBe(true);
    expect(p.shapes.length).toBeGreaterThan(0);
    expect(texts(p)).toEqual(['DEV']);
  });

  it('keeps the ends of the path on ground a little higher than the airport', () => {
    const markers = path.markers.map((m) => ({ ...m, altitude: altitude(400) }));
    const above = (m: number) => () => meters(altitude(400) + m);
    expect(picture({ path: { ...path, markers }, ground: above(40) }).dots).toHaveLength(3);
    expect(picture({ path: { ...path, markers }, ground: above(400) }).dots).toEqual([]);
  });

  it('never lets labels overlap', () => {
    for (const zoom of [3, 4, 5, 6, 7, 8])
      for (const bearing of [0, 90]) {
        const { labels } = picture(flying(500), { zoom, bearing });
        labels.forEach((a, i) => {
          for (const b of labels.slice(i + 1)) expect(overlaps(a.box, b.box)).toBe(false);
        });
      }
  });
});
