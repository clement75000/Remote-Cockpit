import { describe, expect, it } from 'vitest';
import { feet, feetToMeters, meters } from '@remote-cockpit/domain';
import { flightPlanFeatures } from '../models/flight-plan-layers';
import {
  fromMercator,
  mercatorPerMeter,
  mercatorPerPixel,
  nearestCopy,
  toMercator,
} from '../models/mercator';
import { buildPath3d, MAX_VERTEX_SPACING_NM, type PathSection } from '../models/path-3d';
import { FLOATS_PER_VERTEX, pathMesh } from '../models/path-3d-mesh';
import {
  cameraHeightM,
  EXAGGERATION_STEPS,
  MAX_SHARE_OF_CAMERA,
  verticalExaggeration,
  type Exaggeration,
} from '../models/vertical-exaggeration';
import { routeView, viewBearing, viewPitch, viewTrack, VIEWS_3D } from '../models/view-3d';
import { planOf, profileOf } from './scene-fixtures';

const FL350 = feetToMeters(feet(35_000));
const at = (nm: number) => nm / 60;

describe('Mercator plane', () => {
  it('is the unit square, and goes there and back', () => {
    expect(toMercator({ lat: 0, lon: 0 })).toEqual({ x: 0.5, y: 0.5 });
    const there = toMercator({ lat: 49, lon: 2.5 });
    expect(there.y).toBeLessThan(0.5);
    const back = fromMercator(there);
    expect(back.lat).toBeCloseTo(49, 9);
    expect(back.lon).toBeCloseTo(2.5, 9);
  });

  it('knows how large a metre and a pixel are', () => {
    expect(mercatorPerMeter(60)).toBeCloseTo(2 * mercatorPerMeter(0), 12);
    expect(mercatorPerPixel(1)).toBe(1 / 1024);
  });

  it('picks the copy of the world nearest to a point', () => {
    expect(nearestCopy(0.01, 0.99)).toBeCloseTo(1.01, 12);
    expect(nearestCopy(0.5, 0.6)).toBe(0.5);
  });
});

describe('vertical exaggeration', () => {
  const top = meters(11_000);
  const view = (zoom: number) => ({ zoom, latitude: 45, viewportHeightPx: 600, top });
  const zooms = Array.from({ length: 141 }, (_, i) => i / 10);

  it('steps down from ×20 on a whole route to true scale close up', () => {
    const steps = zooms.map((zoom) => verticalExaggeration(view(zoom), null));
    expect([...new Set(steps)]).toEqual([...EXAGGERATION_STEPS].reverse());
  });

  it('keeps the path below the camera, except where even true scale does not fit', () => {
    for (const zoom of zooms) {
      const factor = verticalExaggeration(view(zoom), null);
      if (factor > 1)
        expect(factor * top).toBeLessThanOrEqual(MAX_SHARE_OF_CAMERA * cameraHeightM(view(zoom)));
    }
  });

  it('stretches more on a larger map and for a lower path', () => {
    const small = verticalExaggeration(view(8), null);
    expect(verticalExaggeration({ ...view(8), viewportHeightPx: 1_400 }, null)).toBeGreaterThan(
      small,
    );
    expect(verticalExaggeration({ ...view(8), top: meters(3_000) }, null)).toBeGreaterThan(small);
  });

  it('does not flicker when the zoom trembles around a step', () => {
    for (const boundary of zooms) {
      let factor: Exaggeration | null = null;
      const seen: Exaggeration[] = [];
      for (let i = 0; i < 20; i += 1) {
        factor = verticalExaggeration(view(boundary + (i % 2 === 0 ? 0.05 : -0.05)), factor);
        seen.push(factor);
      }
      // It may settle on another step once, never go back and forth.
      expect(new Set(seen.slice(1)).size).toBe(1);
    }
  });

  it('follows a zoom all the way in and out again', () => {
    const start = verticalExaggeration(view(2), null);
    const close = verticalExaggeration(view(14), start);
    expect([start, close, verticalExaggeration(view(2), close)]).toEqual([20, 1, 20]);
  });
});

describe('3D path', () => {
  const origin = { ident: 'ORIG', at: [0, 0] } as const;
  const plan = planOf(
    origin,
    { ident: 'CLB', at: [0, at(60)], constraints: [{ kind: 'altAtOrBelow', altitudeFt: 9_000 }] },
    { ident: 'MID', at: [0, at(200)] },
    {
      ident: 'STAR',
      at: [0, at(300)],
      segment: 'star',
      constraints: [{ kind: 'altWindow', lowerFt: 11_000, upperFt: 15_000 }],
    },
    { ident: 'DEST', at: [0, at(340)], segment: 'destination' },
    {
      ident: 'MISS',
      at: [0, at(350)],
      segment: 'missedApproach',
      constraints: [{ kind: 'altAt', altitudeFt: 4_000 }],
    },
  );
  const profile = profileOf(plan);
  const path = buildPath3d(plan, profile);
  const lonOf = (x: number) => x * 360 - 180;

  it('runs unbroken from the origin to the destination, without the missed approach', () => {
    expect(path.sections).toHaveLength(1);
    const section = path.sections[0] ?? [];
    expect(lonOf(section[0]?.x ?? 0)).toBeCloseTo(0, 9);
    expect(lonOf(section.at(-1)?.x ?? 0)).toBeCloseTo(at(340), 6);
    expect(path.top).toBeCloseTo(FL350, 6);
    expect(path.fixes.map((f) => f.ident)).toEqual(['MID', 'DEST']);
  });

  it('has a vertex at every point of the profile, at its altitude', () => {
    const section = path.sections[0] ?? [];
    const end = section.at(-1)?.x ?? 0;
    const nmOf = (x: number) => ((x - 0.5) / (end - 0.5)) * profile.totalDistanceNm;
    for (const point of profile.points) {
      const off = section.map((v) => Math.abs(nmOf(v.x) - point.distanceFromOriginNm));
      const nearest = section[off.indexOf(Math.min(...off))];
      expect(Math.min(...off)).toBeLessThan(0.1);
      expect(nearest?.altitude).toBeCloseTo(feetToMeters(feet(point.altitudeFt)), 0);
    }
  });

  it('stands T/C, T/D and BOD on their altitudes', () => {
    expect(path.markers.map((m) => m.label.split(' ')[0])).toEqual(['T/C', 'T/D', 'BOD']);
    expect(path.markers[0]?.altitude).toBeCloseTo(FL350, 6);
    expect(lonOf(path.markers[1]?.x ?? 0) * 60).toBeCloseTo(profile.tod.distanceFromOriginNm, 0);
  });

  it('turns constraints into floors and ceilings with the verdict of the profile', () => {
    expect(path.gates.map((g) => g.label)).toEqual([
      expect.stringMatching(/^CLB -9\s000$/),
      'STAR FL110-FL150',
    ]);
    const [climb, star] = path.gates;
    expect(climb).toMatchObject({ floor: null, ceiling: feetToMeters(feet(9_000)) });
    expect(star).toMatchObject({
      floor: feetToMeters(feet(11_000)),
      ceiling: feetToMeters(feet(15_000)),
    });
    expect(path.gates.map((g) => g.met)).toEqual(profile.constraints.map((c) => c.met));
  });

  it("names the plan's own T/D on the ground, beside the computed one", () => {
    const marker = {
      kind: 'tod',
      position: { lat: 0, lon: 4 },
      distanceFromOriginNm: 240,
    } as const;
    const { fixes } = buildPath3d({ ...plan, markers: [marker] }, profile);
    expect(fixes[0]).toMatchObject({ ident: 'FMS T/D', distanceNm: 240 });
  });

  it('breaks where the map draws no route: after a discontinuity and on a vector leg', () => {
    const broken = planOf(
      origin,
      { ident: 'A', at: [0, 1], discontinuityAfter: true },
      { ident: 'B', at: [0, 2] },
      { ident: 'C', at: [0, 3] },
      { ident: 'VECT', at: [0, 4], legType: 'VM' },
      { ident: 'D', at: [0, 5] },
      { ident: 'DEST', at: [0, 6], segment: 'destination' },
    );
    const spans = buildPath3d(broken, profileOf(broken)).sections.map((s) =>
      [s[0], s.at(-1)].map((v) => Math.round(lonOf(v?.x ?? 0))),
    );
    const drawn = flightPlanFeatures(broken, null).features.flatMap(({ geometry }) =>
      geometry.type === 'LineString' ? [geometry.coordinates.map(([lon]) => lon)] : [],
    );
    expect(spans).toEqual([
      [0, 1],
      [2, 3],
      [4, 6],
    ]);
    // The same legs as the route on the ground.
    expect(drawn).toEqual([
      [0, 1],
      [2, 3],
      [4, 5],
      [5, 6],
    ]);
  });

  it('follows the line the map draws on a long leg, not the great circle', () => {
    const north = planOf(
      { ident: 'ORIG', at: [55, -40] },
      { ident: 'DEST', at: [55, 0], segment: 'destination' },
    );
    const section = buildPath3d(north, profileOf(north)).sections[0] ?? [];
    const y = toMercator({ lat: 55, lon: 0 }).y;
    for (const vertex of section) expect(vertex.y).toBeCloseTo(y, 12);
    expect(section.length).toBeGreaterThan(1_300 / MAX_VERTEX_SPACING_NM);
    const xs = section.map((v) => v.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });

  it('crosses the 180° meridian the short way', () => {
    const pacific = planOf(
      { ident: 'ORIG', at: [0, 177] },
      { ident: 'MID', at: [0, -179] },
      { ident: 'DEST', at: [0, -176], segment: 'destination' },
    );
    const xs = (buildPath3d(pacific, profileOf(pacific)).sections[0] ?? []).map((v) => v.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(7 / 360, 6);
  });
});

describe('3D path mesh', () => {
  const vertex = (x: number, y: number, altitude: number) => ({ x, y, altitude: meters(altitude) });
  const rows = (data: Float32Array) =>
    Array.from({ length: data.length / FLOATS_PER_VERTEX }, (_, i) => [
      ...data.slice(i * FLOATS_PER_VERTEX, (i + 1) * FLOATS_PER_VERTEX),
    ]);

  it('hangs a curtain from the path to the ground, relative to the first vertex', () => {
    const section: PathSection = [vertex(0.5, 0.5, 100), vertex(0.625, 0.5, 200)];
    const mesh = pathMesh([section]);
    expect(mesh.origin).toEqual({ x: 0.5, y: 0.5 });
    expect(mesh.spanX).toEqual([0.5, 0.625]);
    const curtain = rows(mesh.curtain);
    expect(curtain).toHaveLength(6);
    // altitude and edge coordinate: ground 0, path 1
    expect(new Set(curtain.map((r) => `${String(r[2])}/${String(r[5])}`))).toEqual(
      new Set(['0/0', '100/1', '200/1']),
    );
  });

  it('gives the ribbon its width across the direction of flight, kept in a bend', () => {
    const straight = rows(pathMesh([[vertex(0, 0, 1), vertex(1, 0, 1)]]).ribbon);
    expect(straight.map((r) => r.slice(3, 5).map(Math.abs))).toEqual(straight.map(() => [0, 1]));
    const bend = rows(pathMesh([[vertex(0, 0, 1), vertex(1, 0, 1), vertex(1, 1, 1)]]).ribbon);
    const corner = bend.filter((r) => r[0] === 1 && r[1] === 0);
    for (const row of corner) expect(Math.hypot(row[3] ?? 0, row[4] ?? 0)).toBeCloseTo(Math.SQRT2);
  });

  it('makes no spike where the route doubles back', () => {
    const back = rows(pathMesh([[vertex(0, 0, 1), vertex(1, 0, 1), vertex(0, 0.01, 1)]]).ribbon);
    for (const row of back) expect(Math.hypot(row[3] ?? 0, row[4] ?? 0)).toBeLessThanOrEqual(2);
  });

  it('skips a section without length, and is empty without any', () => {
    expect(pathMesh([[vertex(0, 0, 1), vertex(0, 0, 1)]]).ribbon).toHaveLength(0);
    expect(pathMesh([]).curtain).toHaveLength(0);
  });
});

describe('3D views', () => {
  it('looks along the track, across it, or from above', () => {
    expect(VIEWS_3D.map(({ id }) => [viewBearing(id, 120), viewPitch(id)])).toEqual([
      [120, 60],
      [30, 60],
      [120, 0],
    ]);
  });

  it('uses the heading while the track means nothing', () => {
    expect(viewTrack({ track: 10, heading: 200, groundSpeed: 0 })).toBe(200);
    expect(viewTrack({ track: 10, heading: 200, groundSpeed: 250 })).toBe(10);
  });

  it('shows the whole route when there is no aircraft', () => {
    const points = [toMercator({ lat: 0, lon: 0 }), toMercator({ lat: 0, lon: 10 })];
    const view = routeView(points, { width: 1_000, height: 600 });
    expect(view?.center.lon).toBeCloseTo(5, 6);
    expect(view?.track).toBeCloseTo(90, 6);
    const widthPx = 10 / 360 / mercatorPerPixel(view?.zoom ?? 0);
    expect(widthPx).toBeCloseTo(360, 3);
    expect(routeView([], { width: 1, height: 1 })).toBeNull();
  });
});
