import { describe, expect, it } from 'vitest';
import { destinationPoint } from '../geo';
import { buildFlightPlan, type Constraint } from '../flight-plan';
import { feet, feetPerMinute, knots, meters, nauticalMiles } from '../units';
import { vnavStatus, type VnavSample } from './descent-advisor';
import {
  altitudeOnProfile,
  computeVerticalProfile,
  type VerticalProfile,
} from './vertical-profile';

const NM = 1852;
const east = (nm: number) => destinationPoint({ lat: 0, lon: 0 }, 90, meters(nm * NM));

/** 400 NM east at FL350, with a STAR fix at or below FL110 40 NM before the destination. */
function profile(
  constraints: readonly Constraint[] = [{ kind: 'altAtOrBelow', altitudeFt: 11_000 }],
): VerticalProfile {
  const plan = buildFlightPlan({
    id: 'p',
    source: 'planFile',
    importedAt: 0,
    callsign: null,
    origin: { icao: 'ORIG', name: null, position: east(0), runway: null, elevationFt: 0 },
    destination: { icao: 'DEST', name: null, position: east(400), runway: null, elevationFt: 0 },
    alternate: null,
    cruiseAltitudeFt: 35_000,
    route: '',
    approach: null,
    waypoints: [
      {
        ident: 'KERAX',
        name: null,
        kind: 'fix',
        position: east(360),
        via: null,
        segment: 'star',
        plannedAltitudeFt: null,
        constraints,
      },
      {
        ident: 'DEST',
        name: null,
        kind: 'airport',
        position: east(400),
        via: null,
        segment: 'destination',
        plannedAltitudeFt: null,
      },
    ],
  });
  const result = computeVerticalProfile(plan);
  if (!result.ok) throw new Error(result.error.kind);
  return result.value;
}

const PROFILE = profile();

/** The aircraft `alongNm` from the origin, `deviationFt` off the profile. */
function sample(alongNm: number, deviationFt = 0, overrides: Partial<VnavSample> = {}): VnavSample {
  return {
    altitudeFt: feet(altitudeOnProfile(PROFILE, alongNm) + deviationFt),
    verticalSpeedFpm: feetPerMinute(-2_000),
    groundSpeedKt: knots(420),
    onGround: false,
    distanceToDestinationNm: nauticalMiles(400 - alongNm),
    ...overrides,
  };
}

describe('vnavStatus', () => {
  it('is preflight on the ground at the origin and landed at the destination', () => {
    const atGate = vnavStatus(PROFILE, sample(0, 0, { onGround: true, groundSpeedKt: knots(0) }));
    expect(atGate).toMatchObject({
      phase: 'preflight',
      advice: 'none',
      pathVerticalSpeedFpm: null,
    });
    expect(vnavStatus(PROFILE, sample(400, 0, { onGround: true })).phase).toBe('landed');
  });

  it('climbs, then cruises with the distance to TOD', () => {
    expect(
      vnavStatus(PROFILE, sample(20, 0, { verticalSpeedFpm: feetPerMinute(2_500) })),
    ).toMatchObject({
      phase: 'climb',
      advice: 'climb',
    });
    const cruise = vnavStatus(PROFILE, sample(200, 0, { verticalSpeedFpm: feetPerMinute(0) }));
    expect(cruise.phase).toBe('cruise');
    expect(cruise.advice).toBe('cruise');
    expect(cruise.distanceToTodNm).toBeCloseTo(PROFILE.tod.distanceFromOriginNm - 200, 1);
    expect(cruise.pathVerticalSpeedFpm).toBe(0);
  });

  it('says "descend now" at the TOD', () => {
    const atTod = PROFILE.tod.distanceFromOriginNm - 0.5;
    expect(
      vnavStatus(PROFILE, sample(atTod, 0, { verticalSpeedFpm: feetPerMinute(0) })).advice,
    ).toBe('descendNow');
    // Past the TOD and still level: high, not yet descending.
    const past = vnavStatus(
      PROFILE,
      sample(PROFILE.tod.distanceFromOriginNm + 3, 900, { verticalSpeedFpm: feetPerMinute(0) }),
    );
    expect(past).toMatchObject({ phase: 'descent', advice: 'descendNow' });
  });

  it('reports the deviation and advises on the descent path', () => {
    const along = PROFILE.tod.distanceFromOriginNm + 20;
    const onPath = vnavStatus(PROFILE, sample(along, 100));
    expect(onPath).toMatchObject({ phase: 'descent', advice: 'onPath', verticalDeviationFt: 100 });
    // Idle descent at 420 kt GS: about -2,300 fpm along the path.
    expect(onPath.pathVerticalSpeedFpm).toBeLessThan(-2_000);
    expect(vnavStatus(PROFILE, sample(along, 600)).advice).toBe('high');
    expect(vnavStatus(PROFILE, sample(along, 1_500)).advice).toBe('expedite');
    expect(vnavStatus(PROFILE, sample(along, -800)).advice).toBe('low');
  });

  it('gives the V/S and path angle required for the next constraint', () => {
    const along = 340; // 20 NM before KERAX, at or below FL110
    const status = vnavStatus(
      PROFILE,
      sample(along, 0, { altitudeFt: feet(15_000), groundSpeedKt: knots(300) }),
    );
    expect(status.nextConstraint).toMatchObject({
      ident: 'KERAX',
      distanceNm: 20,
      targetAltitudeFt: 11_000,
      // 4,000 ft in 20 NM at 300 kt (4 min): -1,000 fpm, about -1.9°.
      requiredVerticalSpeedFpm: -1_000,
      requiredFlightPathAngleDeg: -1.9,
    });
  });

  it('advises to expedite when the next constraint needs more than an idle descent', () => {
    const status = vnavStatus(PROFILE, sample(350, 0, { altitudeFt: feet(25_000) }));
    expect(status.nextConstraint?.requiredVerticalSpeedFpm).toBeLessThan(-3_500);
    expect(status.advice).toBe('expedite');
  });

  it('gives no required V/S when too slow or already below the target', () => {
    const slow = vnavStatus(PROFILE, sample(340, 0, { groundSpeedKt: knots(10) }));
    expect(slow.nextConstraint?.requiredVerticalSpeedFpm).toBeNull();
    expect(slow.pathVerticalSpeedFpm).toBeNull();
    const below = vnavStatus(PROFILE, sample(340, 0, { altitudeFt: feet(9_000) }));
    expect(below.nextConstraint?.requiredVerticalSpeedFpm).toBeNull();
  });

  it('gives no advice on the final approach, and no next constraint after the last one', () => {
    const final = vnavStatus(PROFILE, sample(395, 0));
    expect(final).toMatchObject({ phase: 'approach', advice: 'none', nextConstraint: null });
    expect(final.distanceToBodNm).toBeLessThan(0);
  });

  it('ignores constraints without an upper limit', () => {
    const p = profile([{ kind: 'altAtOrAbove', altitudeFt: 5_000 }]);
    expect(vnavStatus(p, sample(340)).nextConstraint).toBeNull();
  });
});
