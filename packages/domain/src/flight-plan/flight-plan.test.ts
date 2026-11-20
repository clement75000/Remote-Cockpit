import { describe, expect, it } from 'vitest';
import { destinationPoint, distanceBetween, trackPosition, type GeoPoint } from '../geo';
import { meters } from '../units';
import { buildFlightPlan, legStart, type FlightPlanInput } from './flight-plan';
import { sequenceFlightPlan, turnAnticipationNm, type PlanSample } from './sequencer';

const NM = 1852;
const at = (from: GeoPoint, bearing: number, nm: number): GeoPoint =>
  destinationPoint(from, bearing, meters(nm * NM));

/**
 * Test route: origin, 20 NM west (SID), a 90° right turn and 40 NM north (enroute), a 30° turn
 * and 30 NM (STAR), then the destination 10 NM on.
 */
const ORIGIN = { lat: 49.0, lon: 2.5 };
const WP1 = at(ORIGIN, 270, 20);
const WP2 = at(WP1, 0, 40);
const WP3 = at(WP2, 30, 30);
const DEST = at(WP3, 30, 10);

const INPUT: FlightPlanInput = {
  id: 'test',
  source: 'simbrief',
  importedAt: 0,
  callsign: 'TST123',
  origin: { icao: 'ORIG', name: 'Origin', position: ORIGIN, runway: '27L', elevationFt: 392 },
  destination: {
    icao: 'DEST',
    name: 'Destination',
    position: DEST,
    runway: '03',
    elevationFt: 100,
  },
  alternate: null,
  cruiseAltitudeFt: 35_000,
  route: 'SID1A WP1 UN1 WP2 STAR1B',
  approach: 'ILS03',
  waypoints: [
    {
      ident: 'WP1',
      name: null,
      kind: 'fix',
      position: WP1,
      via: 'SID1A',
      segment: 'sid',
      plannedAltitudeFt: 8_000,
    },
    {
      ident: 'WP2',
      name: null,
      kind: 'navaid',
      position: WP2,
      via: 'UN1',
      segment: 'enroute',
      plannedAltitudeFt: 35_000,
    },
    {
      ident: 'WP3',
      name: null,
      kind: 'fix',
      position: WP3,
      via: 'STAR1B',
      segment: 'star',
      plannedAltitudeFt: 10_000,
      constraints: [
        { kind: 'altAtOrAbove', altitudeFt: 10_000 },
        { kind: 'speedAtOrBelow', speedKt: 250 },
      ],
    },
    {
      ident: 'DEST',
      name: 'Destination',
      kind: 'airport',
      position: DEST,
      via: null,
      segment: 'destination',
      plannedAltitudeFt: 100,
    },
  ],
  markers: [{ kind: 'toc', position: at(WP1, 0, 10) }],
};
const PLAN = buildFlightPlan(INPUT);

const airborne = (position: GeoPoint, groundSpeedKt = 420): PlanSample => ({
  position,
  groundSpeedKt,
  onGround: false,
});

describe('trackPosition', () => {
  it('measures cross-track (right positive) and along-track on a great circle', () => {
    const p = at(at(ORIGIN, 0, 10), 90, 2); // 10 NM along a northbound track, 2 NM right
    const { crossTrack, alongTrack } = trackPosition(ORIGIN, at(ORIGIN, 0, 50), p);
    expect(crossTrack / NM).toBeCloseTo(2, 2);
    expect(alongTrack / NM).toBeCloseTo(10, 1);
    expect(
      trackPosition(ORIGIN, at(ORIGIN, 0, 50), at(ORIGIN, 180, 5)).alongTrack / NM,
    ).toBeCloseTo(-5, 1);
  });
});

describe('buildFlightPlan', () => {
  it('computes courses and distances, and names the procedures', () => {
    expect(PLAN.legs.map((l) => [l.to.ident, l.courseTrue, l.distanceNm])).toEqual([
      ['WP1', 270, 20],
      ['WP2', 0, 40],
      ['WP3', 30, 30],
      ['DEST', 30, 10],
    ]);
    expect(PLAN.totalDistanceNm).toBe(100);
    expect(PLAN.sid).toBe('SID1A');
    expect(PLAN.star).toBe('STAR1B');
    expect(PLAN.approach).toBe('ILS03');
    expect(PLAN.legs[2]?.constraints).toHaveLength(2);
    expect(PLAN.markers[0]).toMatchObject({ kind: 'toc', distanceFromOriginNm: 30 });
    expect(legStart(PLAN, 0)).toEqual(ORIGIN);
    expect(legStart(PLAN, 2)).toEqual(WP2);
    expect(PLAN.origin.runwayThreshold).toBeNull();
  });

  it('starts the route at the departure runway threshold when known', () => {
    const threshold = at(ORIGIN, 90, 2);
    const plan = buildFlightPlan({
      ...INPUT,
      origin: { ...INPUT.origin, runwayThreshold: threshold },
    });
    expect(plan.origin.runwayThreshold).toEqual(threshold);
    expect(legStart(plan, 0)).toEqual(threshold);
    expect(plan.legs[0]?.distanceNm).toBe(22);
    expect(plan.totalDistanceNm).toBe(102);
    expect(plan.markers[0]).toMatchObject({ kind: 'toc', distanceFromOriginNm: 32 });
  });
});

describe('turnAnticipationNm', () => {
  const [leg1, leg2, leg3] = PLAN.legs;
  it('grows with speed and turn angle and is zero for overfly turns or the last leg', () => {
    if (!leg1 || !leg2 || !leg3) throw new Error('legs');
    const right90 = turnAnticipationNm(leg1, leg2, 250);
    expect(right90).toBeGreaterThan(1);
    expect(right90).toBeLessThan(2);
    expect(turnAnticipationNm(leg1, leg2, 450)).toBeGreaterThan(right90);
    expect(turnAnticipationNm(leg2, leg3, 250)).toBeLessThan(right90);
    expect(turnAnticipationNm(leg3, undefined, 250)).toBe(0);
    expect(turnAnticipationNm({ ...leg1, courseTrue: 0 }, { ...leg2, courseTrue: 170 }, 250)).toBe(
      0,
    );
  });
});

describe('sequenceFlightPlan', () => {
  it('starts on the first leg while on the ground at the origin', () => {
    const progress = sequenceFlightPlan(PLAN, null, {
      position: ORIGIN,
      groundSpeedKt: 15,
      onGround: true,
    });
    expect(progress).toMatchObject({
      activeLegIndex: 0,
      distanceToNextNm: 20,
      timeToNextS: null,
      complete: false,
    });
    expect(progress.distanceToDestinationNm).toBe(100);
  });

  it('sequences each waypoint at the start of the turn, not after it', () => {
    let index: number | null = 0;
    const indexAt = (p: GeoPoint, gs = 250) => {
      index = sequenceFlightPlan(PLAN, index, airborne(p, gs)).activeLegIndex;
      return index;
    };
    expect(indexAt(at(ORIGIN, 270, 10))).toBe(0);
    expect(indexAt(at(ORIGIN, 270, 18))).toBe(0); // 2 NM before WP1, anticipation ~1.4 NM
    expect(indexAt(at(ORIGIN, 270, 19))).toBe(1); // inside the anticipation: turning
    expect(indexAt(at(WP1, 0, 20))).toBe(1);
    expect(indexAt(at(WP2, 30, 5))).toBe(2); // passed WP2
    expect(indexAt(at(WP3, 30, 3))).toBe(3); // last leg
  });

  it('reports distance, time and cross-track on the active leg', () => {
    const p = at(at(WP1, 0, 20), 270, 1.5); // halfway to WP2, 1.5 NM left
    const progress = sequenceFlightPlan(PLAN, 1, airborne(p, 360));
    expect(progress.activeLegIndex).toBe(1);
    expect(progress.crossTrackNm).toBeCloseTo(-1.5, 1);
    expect(progress.distanceToNextNm).toBeCloseTo(20.1, 1);
    expect(progress.timeToNextS).toBeCloseTo(201, -1);
    expect(progress.distanceToDestinationNm).toBeCloseTo(60.1, 1);
  });

  it('never steps back, and resynchronises forward after a direct-to', () => {
    // Flying back towards the origin on leg 2 keeps leg 2 active.
    expect(sequenceFlightPlan(PLAN, 1, airborne(at(WP1, 0, 2))).activeLegIndex).toBe(1);
    // Direct to WP3, now established on the STAR leg far from leg 2: the plan follows.
    const onStar = at(WP2, 30, 15);
    expect(sequenceFlightPlan(PLAN, 1, airborne(onStar)).activeLegIndex).toBe(2);
    // A small deviation does not trigger it.
    expect(sequenceFlightPlan(PLAN, 1, airborne(at(at(WP1, 0, 20), 90, 4))).activeLegIndex).toBe(1);
  });

  it('picks the matching leg for a plan loaded in flight', () => {
    expect(sequenceFlightPlan(PLAN, null, airborne(at(WP1, 0, 30))).activeLegIndex).toBe(1);
    expect(sequenceFlightPlan(PLAN, null, airborne(at(WP2, 30, 10))).activeLegIndex).toBe(2);
    // 25 NM off every leg: fly to the nearest waypoint (WP2), not to a leg it is far from.
    expect(sequenceFlightPlan(PLAN, null, airborne(at(WP2, 120, 25))).activeLegIndex).toBe(1);
  });

  it('completes on the ground at the destination', () => {
    const landed = sequenceFlightPlan(PLAN, 3, {
      position: DEST,
      groundSpeedKt: 20,
      onGround: true,
    });
    expect(landed).toMatchObject({ activeLegIndex: 3, complete: true, distanceToDestinationNm: 0 });
    expect(distanceBetween(DEST, PLAN.destination.position)).toBe(0);
  });
});
