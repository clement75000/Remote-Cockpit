import { describe, expect, it } from 'vitest';
import { CAMERA_TRAVEL_PLANS } from '@remote-cockpit/shared';
import {
  CAMERA_TRAVEL_PLAN_BY_ID,
  CAMERA_TRAVEL_PLAN_LIST,
  TRAVEL_MAX_DISTANCE_M,
  TRAVEL_MIN_ABOVE_GROUND_M,
  createTravelRun,
  isSequenceView,
  travelViewAt,
  travelViewsMissing,
  lookAt,
  travelPlanDurationSec,
  travelPlanMismatch,
  withHold,
  wrap180,
  type CameraTravelPlan,
  type TravelPose,
} from './camera-travel';

const KT = 0.514444;

/** Heading east, in flight unless overridden. */
const pose = (overrides: Partial<TravelPose> = {}): TravelPose => ({
  latitude: 49,
  longitude: 2.5,
  altitude: 1000,
  altitudeAboveGround: 900,
  heading: 90,
  groundSpeed: 0,
  ...overrides,
});

/** The pose `seconds` later, flying east at its ground speed. */
const later = (p: TravelPose, seconds: number): TravelPose => ({
  ...p,
  longitude:
    p.longitude +
    (p.groundSpeed * KT * seconds) /
      (6_371_000 * Math.cos(p.latitude * (Math.PI / 180))) /
      (Math.PI / 180),
});

const plan = (overrides: Partial<CameraTravelPlan>): CameraTravelPlan => ({
  id: 'highOrbit',
  label: 'Test',
  description: 'Test',
  group: 'air',
  when: { onGround: false },
  segments: [],
  ...overrides,
});

describe('camera travelling plans: catalogue', () => {
  it('has one plan per contract id, each with a sensible length', () => {
    expect(CAMERA_TRAVEL_PLAN_LIST.map((p) => p.id)).toEqual([...CAMERA_TRAVEL_PLANS]);
    for (const p of CAMERA_TRAVEL_PLAN_LIST) {
      expect(CAMERA_TRAVEL_PLAN_BY_ID[p.id]).toBe(p);
      expect(travelPlanDurationSec(p)).toBeGreaterThan(5);
      // The walk-around goes all the way round the aircraft at a walk, and Exterior cams shows
      // each of the 13 cameras; the moves are short.
      const long = p.id === 'walkAround' || p.id === 'exteriorCuts';
      expect(travelPlanDurationSec(p)).toBeLessThanOrEqual(long ? 90 : 45);
      for (const s of p.segments) if (s.kind === 'path') expect(s.keys.length).toBeGreaterThan(1);
    }
  });

  it('keeps the belly shot clear of the fuselage', () => {
    const belly = CAMERA_TRAVEL_PLAN_BY_ID.gearBelly.segments[0];
    if (belly?.kind !== 'path') throw new Error('path expected');
    for (const [x, y] of belly.keys) expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(12);
  });

  it('says why a plan does not fit what the aircraft is doing', () => {
    const { gateOrbit, taxiRoadside, highOrbit } = CAMERA_TRAVEL_PLAN_BY_ID;
    expect(travelPlanMismatch(gateOrbit, { onGround: true, groundSpeed: 0 })).toBeNull();
    expect(travelPlanMismatch(gateOrbit, { onGround: true, groundSpeed: 12 })).toBe(
      'Stopped only.',
    );
    expect(travelPlanMismatch(gateOrbit, { onGround: false, groundSpeed: 200 })).toBe(
      'Only on the ground.',
    );
    expect(travelPlanMismatch(taxiRoadside, { onGround: true, groundSpeed: 2 })).toMatch(
      /Above 6 kt only/,
    );
    expect(travelPlanMismatch(taxiRoadside, { onGround: true, groundSpeed: 140 })).toBe(
      'Taxi speed only.',
    );
    expect(travelPlanMismatch(highOrbit, { onGround: true, groundSpeed: 0 })).toBe(
      'Only in flight.',
    );
  });

  it('has ground plans parked, at taxi speed and on the take-off roll', () => {
    const fits = (groundSpeed: number) =>
      CAMERA_TRAVEL_PLAN_LIST.filter(
        (p) =>
          p.group === 'ground' && travelPlanMismatch(p, { onGround: true, groundSpeed }) === null,
      ).map((p) => p.id);
    expect(fits(0)).toEqual([
      'walkAround',
      'gateOrbit',
      'craneReveal',
      'noseGear',
      'engineCloseUp',
      'apronHighArc',
    ]);
    expect(fits(15)).toEqual(['taxiRoadside', 'taxiFollow', 'noseGear']);
    expect(fits(120)).toEqual(['taxiFollow', 'takeoffChase']);
    expect(
      travelPlanMismatch(CAMERA_TRAVEL_PLAN_BY_ID.takeoffChase, {
        onGround: true,
        groundSpeed: 15,
      }),
    ).toBe('Above 30 kt only.');
  });

  it('walks round the aircraft at eye height, clear of the fuselage and the engines', () => {
    const run = createTravelRun(CAMERA_TRAVEL_PLAN_BY_ID.walkAround);
    for (const agl of [2.5, 4]) {
      for (let t = 0; t < run.durationSec; t += 0.1) {
        const camera = run.frame(t, pose({ altitudeAboveGround: agl }));
        const at = `${String(agl)} m, ${t.toFixed(1)} s`;
        if (!camera) throw new Error(`no camera at ${at}`);
        const [x, y, z] = camera.position;
        expect(y + agl, at).toBeCloseTo(1.7);
        if (z > -20 && z < 17.5) expect(Math.abs(x), at).toBeGreaterThan(2.2);
        // The nacelles: 5.7 m out, from the intake 3 m ahead back to 1.5 m behind.
        if (z > -1.5 && z < 3.5) expect(Math.abs(Math.abs(x) - 5.7), at).toBeGreaterThan(1.8);
      }
    }
    // It ends at the nose, where it started, looking at it.
    const last = run.frame(run.durationSec - 0.05, pose({ altitudeAboveGround: 3 }));
    expect(last?.position[2]).toBeGreaterThan(20);
  });

  it('keeps the ground close-ups clear of the aircraft', () => {
    // Fuselage about 2 m in radius on the centreline; the engine intake 5.7 m left, 3 m ahead.
    for (const id of ['noseGear', 'engineCloseUp', 'takeoffChase'] as const) {
      const run = createTravelRun(CAMERA_TRAVEL_PLAN_BY_ID[id]);
      for (let t = 0; t < run.durationSec; t += 0.1) {
        const [x, , z] = run.frame(t, pose({ altitudeAboveGround: 3 }))?.position ?? [0, 0, 0];
        expect(Math.abs(x), `${id} at ${t.toFixed(1)} s`).toBeGreaterThan(3);
        expect(Math.hypot(x + 5.7, z - 3), `${id} at ${t.toFixed(1)} s`).toBeGreaterThan(5);
      }
    }
  });
});

describe('camera travelling plans: distance', () => {
  it('keeps the camera within 55 m of the aircraft, where it is drawn in full detail', () => {
    for (const p of CAMERA_TRAVEL_PLAN_LIST) {
      const speeds =
        p.group === 'air' ? [140, 300] : [p.when.minGroundSpeed ?? 0, p.when.maxGroundSpeed ?? 30];
      for (const groundSpeed of speeds) {
        const p0 = pose({ groundSpeed, altitudeAboveGround: p.group === 'ground' ? 3 : 900 });
        const run = createTravelRun(p);
        for (let t = 0; t < run.durationSec; t += 0.1) {
          const camera = run.frame(t, later(p0, t));
          if (!camera) break;
          expect(
            Math.hypot(...camera.position),
            `${p.id} at ${String(groundSpeed)} kt, ${t.toFixed(1)} s`,
          ).toBeLessThanOrEqual(TRAVEL_MAX_DISTANCE_M);
        }
      }
    }
  });
});

describe('camera travelling plans: view sequences', () => {
  const interior = CAMERA_TRAVEL_PLAN_BY_ID.interiorCuts;

  it('holds each view in turn, then is over', () => {
    expect(travelPlanDurationSec(interior)).toBe(42);
    expect(travelViewAt(interior, 0)).toEqual({ index: 0, view: { type: 'pilot', index: 1 } });
    expect(travelViewAt(interior, 13)).toEqual({ index: 2, view: { type: 'fixed', index: 13 } });
    expect(travelViewAt(interior, 42)).toBeNull();
    expect(createTravelRun(interior).frame(1, pose())).toBeNull(); // no 6DOF camera
    expect(isSequenceView({ type: 'fixed', index: 13 })).toBe(true);
    expect(isSequenceView({ type: 'instrument', index: 3 })).toBe(false);
  });

  it('cuts through the 13 exterior aircraft cameras, CAM 1 to 13, anywhere', () => {
    const exterior = CAMERA_TRAVEL_PLAN_BY_ID.exteriorCuts;
    expect(exterior.views?.map(({ view }) => view)).toEqual(
      Array.from({ length: 13 }, (_, index) => ({ type: 'fixed', index })),
    );
    expect(travelPlanDurationSec(exterior)).toBe(78);
    expect(travelViewAt(withHold(exterior, 2), 24.5)).toEqual({
      index: 12,
      view: { type: 'fixed', index: 12 },
    });
    expect(travelPlanMismatch(exterior, { onGround: true, groundSpeed: 0 })).toBeNull();
    expect(travelPlanMismatch(exterior, { onGround: false, groundSpeed: 300 })).toBeNull();
    expect(isSequenceView({ type: 'fixed', index: 0 })).toBe(true);
    const camera = {
      mode: 'cockpit' as const,
      view: null,
      viewCounts: { pilot: 6, instrument: 11, quickview: 8, externalQuickview: 8, fixed: 13 },
    };
    expect(travelViewsMissing(exterior, camera)).toBeNull();
    expect(
      travelViewsMissing(exterior, { ...camera, viewCounts: { ...camera.viewCounts, fixed: 12 } }),
    ).toBe('This aircraft does not have these views.');
  });

  it('holds each shot for the time the pilot set, in plans of held shots only', () => {
    const held = withHold(interior, 10);
    expect(travelPlanDurationSec(held)).toBe(70);
    expect(travelViewAt(held, 25)).toEqual({ index: 2, view: { type: 'fixed', index: 13 } });
    expect(withHold(interior, undefined)).toBe(interior);
    const cuts = CAMERA_TRAVEL_PLAN_BY_ID.fixedCuts;
    expect(travelPlanDurationSec(withHold(cuts, 3))).toBe(cuts.segments.length * 3);
    const orbit = CAMERA_TRAVEL_PLAN_BY_ID.gateOrbit;
    expect(withHold(orbit, 10)).toBe(orbit);
    expect(CAMERA_TRAVEL_PLAN_LIST.filter((p) => p.holds).map((p) => p.id)).toEqual([
      'fixedCuts',
      'interiorCuts',
      'exteriorCuts',
    ]);
  });

  it('plays anywhere, on an aircraft that has its views', () => {
    expect(travelPlanMismatch(interior, { onGround: true, groundSpeed: 0 })).toBeNull();
    expect(travelPlanMismatch(interior, { onGround: false, groundSpeed: 300 })).toBeNull();
    const camera = {
      mode: 'cockpit' as const,
      view: null,
      viewCounts: { pilot: 6, instrument: 11, quickview: 8, externalQuickview: 8, fixed: 19 },
    };
    expect(travelViewsMissing(interior, camera)).toBeNull();
    expect(
      travelViewsMissing(interior, { ...camera, viewCounts: { ...camera.viewCounts, fixed: 4 } }),
    ).toBe('This aircraft does not have these views.');
  });
});

describe('camera travelling plans: geometry', () => {
  it('wraps headings into -180…180 (MSFS refuses a 6DOF frame outside it)', () => {
    expect(wrap180(190)).toBe(-170);
    expect(wrap180(-190)).toBe(170);
    expect(wrap180(540)).toBe(-180);
    expect(lookAt([0, 0, 0], [0, 0, -10]).heading).toBe(-180);
  });

  it('looks at the target: right is positive heading, up is positive pitch', () => {
    expect(lookAt([0, 0, 0], [10, 0, 0])).toEqual({ pitch: 0, heading: 90 });
    expect(lookAt([0, 10, 10], [0, 0, 0]).pitch).toBeCloseTo(-45);
    expect(lookAt([0, 10, 10], [0, 0, 0]).heading).toBeCloseTo(-180);
  });

  it('flies an orbit around the aircraft, facing it, and ends after its length', () => {
    const run = createTravelRun(
      plan({
        segments: [
          {
            kind: 'orbit',
            durationSec: 10,
            radius: 40,
            height: 0,
            fromDeg: 90,
            toDeg: 180,
            ease: 'linear',
          },
        ],
      }),
    );
    expect(run.durationSec).toBe(10);
    const start = run.frame(0, pose());
    expect(start?.position[0]).toBeCloseTo(40); // the right wing
    expect(start?.position[2]).toBeCloseTo(0);
    expect(start?.heading).toBeCloseTo(-90); // looking left, at the aircraft
    const end = run.frame(9.999, pose());
    expect(end?.position[2]).toBeCloseTo(-40, 0); // behind
    expect(end?.heading).toBeCloseTo(0, 0); // looking forward, at the tail
    expect(run.frame(10, pose())).toBeNull();
    expect(run.frame(-1, pose())).toBeNull();
  });

  it('lays a fixed camera out once, so the aircraft rolls past it, and ends when it is far', () => {
    const p0 = pose({ groundSpeed: 20 });
    const run = createTravelRun(
      plan({
        segments: [
          {
            kind: 'fixed',
            durationSec: 12,
            anchor: { ahead: 40, side: 20, up: 2, aboveGround: false },
          },
        ],
      }),
    );
    const first = run.frame(0, p0);
    expect(first?.position[0]).toBeCloseTo(20, 0);
    expect(first?.position[2]).toBeCloseTo(40, 0);
    const passing = run.frame(4, later(p0, 4)); // 41 m flown
    expect(passing?.position[2]).toBeCloseTo(-1, 0); // abeam
    expect(passing?.heading).toBeCloseTo(-87, 0); // looking left at the aircraft
    expect(run.frame(6, later(p0, 6))?.position[2]).toBeLessThan(-20);
    expect(run.frame(11, later(p0, 11))).toBeNull(); // 113 m flown: too far, over
  });

  it('never takes the camera below the ground under the aircraft', () => {
    const run = createTravelRun(
      plan({
        segments: [
          {
            kind: 'path',
            durationSec: 4,
            keys: [
              [0, -30, 20],
              [0, -30, -20],
            ],
          },
        ],
      }),
    );
    const low = run.frame(1, pose({ altitudeAboveGround: 10 }));
    expect(low?.position[1]).toBeCloseTo(-10 + TRAVEL_MIN_ABOVE_GROUND_M);
  });

  it('plays segments one after the other', () => {
    const run = createTravelRun(
      plan({
        segments: [
          {
            kind: 'path',
            durationSec: 2,
            keys: [
              [1, 0, 0],
              [1, 0, 0],
            ],
          },
          {
            kind: 'path',
            durationSec: 3,
            keys: [
              [2, 0, 0],
              [2, 0, 0],
            ],
          },
        ],
      }),
    );
    expect(run.durationSec).toBe(5);
    expect(run.frame(1, pose())?.position[0]).toBeCloseTo(1);
    expect(run.frame(2.5, pose())?.position[0]).toBeCloseTo(2);
  });
});
