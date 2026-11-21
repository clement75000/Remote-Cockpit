import { describe, expect, it } from 'vitest';
import { destinationPoint, distanceBetween, type GeoPoint } from '../geo';
import {
  buildFlightPlan,
  type Constraint,
  type FlightPlan,
  type FlightPlanInput,
  type LegSegment,
} from '../flight-plan';
import { feet, meters, nauticalMiles } from '../units';
import { A320_VNAV_PERFORMANCE, feetPerNm } from './performance';
import {
  TOD_TOLERANCE_NM,
  altitudeOnProfile,
  computeVerticalProfile,
  lowerLimitFt,
  positionAlongPlan,
  upperLimitFt,
  type VerticalProfile,
} from './vertical-profile';
import { VNAV_TEST_ROUTES } from './vnav-test-routes';

const NM = 1852;
const ORIGIN: GeoPoint = { lat: 0, lon: 0 };
/** A point `nm` east of the origin, on the equator. */
const east = (nm: number): GeoPoint => destinationPoint(ORIGIN, 90, meters(nm * NM));

interface Wpt {
  readonly nm: number;
  readonly segment?: LegSegment;
  readonly constraints?: readonly Constraint[];
  readonly plannedAltitudeFt?: number | null;
}

/** A straight route east along the equator, ending at the destination at `totalNm`. */
function plan(
  totalNm: number,
  waypoints: readonly Wpt[] = [],
  overrides: Partial<FlightPlanInput> = {},
): FlightPlan {
  const all = [...waypoints, { nm: totalNm, segment: 'destination' as const }];
  return buildFlightPlan({
    id: 'p',
    source: 'planFile',
    importedAt: 0,
    callsign: null,
    origin: { icao: 'ORIG', name: null, position: ORIGIN, runway: null, elevationFt: 0 },
    destination: {
      icao: 'DEST',
      name: null,
      position: east(totalNm),
      runway: null,
      elevationFt: 0,
    },
    alternate: null,
    cruiseAltitudeFt: 35_000,
    route: '',
    approach: null,
    waypoints: all.map((w, i) => ({
      ident: i === all.length - 1 ? 'DEST' : `W${String(i + 1)}`,
      name: null,
      kind: i === all.length - 1 ? 'airport' : 'fix',
      position: east(w.nm),
      via: null,
      segment: w.segment ?? 'enroute',
      plannedAltitudeFt: w.plannedAltitudeFt ?? null,
      constraints: w.constraints ?? [],
    })),
    ...overrides,
  });
}

function profileOf(p: FlightPlan): VerticalProfile {
  const result = computeVerticalProfile(p);
  if (!result.ok) throw new Error(`no profile: ${result.error.kind}`);
  return result.value;
}

describe('VNAV test routes (Phase 6 exit criterion)', () => {
  it.each(VNAV_TEST_ROUTES.map((r) => [r.name, r] as const))(
    '%s: computed TOD within ±2 NM of the reference',
    (_name, testRoute) => {
      const profile = profileOf(testRoute.plan);
      const delta = profile.tod.distanceFromOriginNm - testRoute.referenceTodNm;
      expect(Math.abs(delta)).toBeLessThanOrEqual(TOD_TOLERANCE_NM);
      expect(profile.cruiseReached).toBe(true);
    },
  );

  it('compares with the TOD the plan source gives (FMS T/D marker)', () => {
    const testRoute = VNAV_TEST_ROUTES[0];
    if (!testRoute) throw new Error('no route');
    const withMarker = buildFlightPlan({
      id: 'm',
      source: 'fms',
      importedAt: 0,
      callsign: null,
      origin: testRoute.plan.origin,
      destination: testRoute.plan.destination,
      alternate: null,
      cruiseAltitudeFt: testRoute.plan.cruiseAltitudeFt,
      route: '',
      approach: null,
      waypoints: testRoute.plan.legs.map((leg) => ({
        ...leg.to,
        via: leg.via,
        segment: leg.segment,
        plannedAltitudeFt: null,
      })),
      markers: [
        { kind: 'toc', position: positionAlongPlan(testRoute.plan, 120) },
        { kind: 'tod', position: positionAlongPlan(testRoute.plan, testRoute.referenceTodNm) },
      ],
    });
    const { reference } = profileOf(withMarker);
    expect(reference?.source).toBe('fms');
    expect(reference?.tocDistanceFromOriginNm).toBeCloseTo(120, 0);
    expect(Math.abs(reference?.todDeltaNm ?? 99)).toBeLessThanOrEqual(2);
    expect(reference?.todWithinTolerance).toBe(true);
  });
});

describe('computeVerticalProfile', () => {
  it('climbs to cruise, cruises, descends to the runway: TOC < TOD < BOD', () => {
    const profile = profileOf(plan(400, [{ nm: 100 }, { nm: 300 }]));
    expect(profile.source).toBe('computed');
    expect(profile.cruiseAltitudeFt).toBe(35_000);
    expect(profile.toc.distanceFromOriginNm).toBeGreaterThan(100);
    expect(profile.toc.distanceFromOriginNm).toBeLessThan(profile.tod.distanceFromOriginNm);
    expect(profile.tod.distanceFromOriginNm).toBeLessThan(profile.bod.distanceFromOriginNm);
    // No approach fix: the final approach starts 3,000 ft above the runway, ~9.4 NM out (3°).
    expect(profile.bod.altitudeFt).toBe(3_000);
    expect(400 - profile.bod.distanceFromOriginNm).toBeCloseTo(9.4, 0);
    expect(profile.points[0]).toEqual({ distanceFromOriginNm: 0, altitudeFt: 0 });
    expect(profile.points.at(-1)).toEqual({ distanceFromOriginNm: 400, altitudeFt: 50 });
    // Markers are placed on the route.
    expect(
      distanceBetween(profile.tod.position, east(profile.tod.distanceFromOriginNm)),
    ).toBeLessThan(200);
    expect(profile.reference).toBeNull();
  });

  it('never climbs during the descent and never exceeds the cruise altitude', () => {
    const profile = profileOf(plan(300));
    const alts = profile.points.map((p) => p.altitudeFt);
    expect(Math.max(...alts)).toBe(35_000);
    const todIndex = profile.points.findIndex(
      (p) => p.distanceFromOriginNm >= profile.tod.distanceFromOriginNm,
    );
    for (let i = todIndex + 1; i < alts.length; i += 1)
      expect(alts[i]).toBeLessThanOrEqual(alts[i - 1] ?? Infinity);
  });

  it('levels off below an "at or below" SID constraint until the waypoint', () => {
    const profile = profileOf(
      plan(400, [
        { nm: 15, segment: 'sid', constraints: [{ kind: 'altAtOrBelow', altitudeFt: 5_000 }] },
      ]),
    );
    expect(altitudeOnProfile(profile, 15)).toBeLessThanOrEqual(5_000);
    expect(altitudeOnProfile(profile, 12)).toBe(5_000);
    expect(profile.constraints[0]).toMatchObject({ ident: 'W1', phase: 'climb', met: true });
    // The climb resumes after the waypoint.
    expect(altitudeOnProfile(profile, 20)).toBeGreaterThan(5_000);
  });

  it('flags an "at or above" climb constraint the climb cannot make', () => {
    const profile = profileOf(
      plan(400, [
        { nm: 5, segment: 'sid', constraints: [{ kind: 'altAtOrAbove', altitudeFt: 9_000 }] },
      ]),
    );
    expect(profile.constraints[0]?.met).toBe(false);
    expect(profile.constraints[0]?.predictedAltitudeFt).toBeLessThan(9_000);
  });

  it('descends earlier for an "at or below" STAR constraint, then flies level to the idle path', () => {
    const free = profileOf(plan(400));
    const constrained = profileOf(
      plan(400, [
        { nm: 340, segment: 'star', constraints: [{ kind: 'altAtOrBelow', altitudeFt: 12_000 }] },
      ]),
    );
    expect(constrained.tod.distanceFromOriginNm).toBeLessThan(free.tod.distanceFromOriginNm);
    expect(altitudeOnProfile(constrained, 340)).toBeLessThanOrEqual(12_000);
    expect(altitudeOnProfile(constrained, 345)).toBe(12_000); // level after the fix
    expect(constrained.constraints[0]?.met).toBe(true);
  });

  it('stays at or above an "at or above" STAR constraint, then descends geometrically', () => {
    const constrained = profileOf(
      plan(400, [
        { nm: 380, segment: 'star', constraints: [{ kind: 'altAtOrAbove', altitudeFt: 9_000 }] },
      ]),
    );
    expect(altitudeOnProfile(constrained, 380)).toBeGreaterThanOrEqual(8_900); // 100 ft tolerance
    expect(altitudeOnProfile(constrained, 390)).toBeLessThan(9_000);
    expect(constrained.constraints[0]?.met).toBe(true);
  });

  it('respects a window constraint', () => {
    const profile = profileOf(
      plan(400, [
        {
          nm: 350,
          segment: 'star',
          constraints: [{ kind: 'altWindow', lowerFt: 11_000, upperFt: 13_000 }],
        },
      ]),
    );
    const alt = altitudeOnProfile(profile, 350);
    expect(alt).toBeGreaterThanOrEqual(10_900);
    expect(alt).toBeLessThanOrEqual(13_100);
  });

  it('starts the final approach at the final approach fix altitude', () => {
    const profile = profileOf(
      plan(400, [
        { nm: 389, segment: 'approach', constraints: [{ kind: 'altAt', altitudeFt: 4_000 }] },
        {
          nm: 395,
          segment: 'approach',
          constraints: [{ kind: 'altAtOrAbove', altitudeFt: 1_500 }],
        },
        { nm: 396, segment: 'approach', constraints: [{ kind: 'speedAtOrBelow', speedKt: 160 }] },
      ]),
    );
    expect(profile.bod.altitudeFt).toBe(4_000);
    expect(400 - profile.bod.distanceFromOriginNm).toBeCloseTo(12.6, 0);
    // Speed constraints are not altitude constraints.
    expect(profile.constraints).toHaveLength(2);
  });

  it('does not reach cruise on a short route: TOC and TOD bound the highest level', () => {
    const profile = profileOf(plan(60));
    expect(profile.cruiseReached).toBe(false);
    expect(profile.toc.distanceFromOriginNm).toBeLessThanOrEqual(profile.tod.distanceFromOriginNm);
    expect(profile.toc.altitudeFt).toBeLessThan(35_000);
    expect(profile.tod.altitudeFt).toBe(profile.toc.altitudeFt);
  });

  it('takes the cruise altitude from planned altitudes when the plan has none', () => {
    const profile = profileOf(
      plan(300, [{ nm: 150, plannedAltitudeFt: 31_000 }], { cruiseAltitudeFt: null }),
    );
    expect(profile.cruiseAltitudeFt).toBe(31_000);
  });

  it('leaves the missed approach out of the profile', () => {
    const base = plan(300);
    const withMissed = plan(300, [], {
      waypoints: [
        ...base.legs.map((leg) => ({
          ...leg.to,
          via: null,
          segment: leg.segment,
          plannedAltitudeFt: null,
        })),
        {
          ident: 'MAP',
          name: null,
          kind: 'fix',
          position: east(320),
          via: null,
          segment: 'missedApproach',
          plannedAltitudeFt: null,
        },
      ],
    });
    expect(withMissed.legs).toHaveLength(2);
    expect(profileOf(withMissed).totalDistanceNm).toBe(profileOf(base).totalDistanceNm);
  });

  it('cannot compute without a route or a cruise altitude', () => {
    expect(computeVerticalProfile(plan(0.5))).toEqual({ ok: false, error: { kind: 'noRoute' } });
    expect(computeVerticalProfile(plan(300, [], { cruiseAltitudeFt: null }))).toEqual({
      ok: false,
      error: { kind: 'noCruiseAltitude' },
    });
  });
});

describe('profile helpers', () => {
  it('places a distance along the plan, clamped to the route', () => {
    const p = plan(100, [{ nm: 40 }]);
    expect(distanceBetween(positionAlongPlan(p, 70), east(70))).toBeLessThan(50);
    expect(distanceBetween(positionAlongPlan(p, 0), ORIGIN)).toBeLessThan(1);
    expect(distanceBetween(positionAlongPlan(p, 500), east(100))).toBeLessThan(1);
  });

  it('interpolates the profile altitude, flat beyond its ends', () => {
    const typed: Pick<VerticalProfile, 'points'> = {
      points: [
        { distanceFromOriginNm: nauticalMiles(10), altitudeFt: feet(1_000) },
        { distanceFromOriginNm: nauticalMiles(20), altitudeFt: feet(3_000) },
      ],
    };
    expect(altitudeOnProfile(typed, 15)).toBe(2_000);
    expect(altitudeOnProfile(typed, 5)).toBe(1_000);
    expect(altitudeOnProfile(typed, 25)).toBe(3_000);
    expect(altitudeOnProfile({ points: [] }, 5)).toBe(0);
  });

  it('reads the limits of every altitude constraint', () => {
    expect(upperLimitFt({ kind: 'altAt', altitudeFt: 5_000 })).toBe(5_000);
    expect(lowerLimitFt({ kind: 'altAt', altitudeFt: 5_000 })).toBe(5_000);
    expect(upperLimitFt({ kind: 'altAtOrAbove', altitudeFt: 5_000 })).toBeNull();
    expect(lowerLimitFt({ kind: 'altAtOrBelow', altitudeFt: 5_000 })).toBeNull();
    expect(upperLimitFt({ kind: 'altWindow', lowerFt: 4_000, upperFt: 6_000 })).toBe(6_000);
    expect(lowerLimitFt({ kind: 'altWindow', lowerFt: 4_000, upperFt: 6_000 })).toBe(4_000);
  });

  it('gives the gradient of each altitude band', () => {
    expect(feetPerNm(A320_VNAV_PERFORMANCE.descent, 5_000)).toBeCloseTo(1_000 / 2.8);
    expect(feetPerNm(A320_VNAV_PERFORMANCE.descent, 30_000)).toBeCloseTo(1_000 / 3.1);
    expect(feetPerNm([], 30_000)).toBe(0);
  });
});
