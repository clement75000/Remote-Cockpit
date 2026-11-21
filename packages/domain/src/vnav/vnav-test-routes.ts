import { destinationPoint, distanceBetween, initialBearing, type GeoPoint } from '../geo';
import {
  buildFlightPlan,
  type Constraint,
  type FlightPlan,
  type FlightPlanWaypointInput,
  type LegSegment,
} from '../flight-plan';
import { meters } from '../units';

/**
 * Test routes of the Phase 6 exit criterion ("within ±2 NM of the FMS TOD"), used by the VNAV
 * tests only.
 *
 * **Reference TOD.** No T/D recorded from the A32NX MCDU is available yet (the recorded FMS
 * fixture of ADR-0012 was taken before performance data was entered, so it has no T/D). The
 * reference is therefore the A320 crews' cross-check of the FMS T/D, from the FCOM descent
 * preparation: 3 NM per 1,000 ft to lose, plus 10 NM to slow down when descending to the
 * runway, measured back from the threshold or from the descent constraint that limits the
 * descent. Replace it with T/D read through the FMS link (`plan.markers`) once recorded: the
 * live comparison is already computed (`VerticalProfile.reference`).
 */
export interface VnavTestRoute {
  readonly name: string;
  readonly plan: FlightPlan;
  /** Reference TOD, NM from the origin along the route. */
  readonly referenceTodNm: number;
}

interface Fix {
  readonly ident: string;
  /** Fraction of the great circle from origin to destination. */
  readonly at: number;
  readonly segment: LegSegment;
  readonly constraints?: readonly Constraint[];
}

interface Airport {
  readonly icao: string;
  readonly position: GeoPoint;
  readonly elevationFt: number;
}

function route(
  name: string,
  origin: Airport,
  destination: Airport,
  cruiseAltitudeFt: number,
  fixes: readonly Fix[],
): FlightPlan {
  const bearing = initialBearing(origin.position, destination.position);
  const length = distanceBetween(origin.position, destination.position);
  const waypoints: FlightPlanWaypointInput[] = fixes.map((fix) => ({
    ident: fix.ident,
    name: null,
    kind: 'fix',
    position: destinationPoint(origin.position, bearing, meters(length * fix.at)),
    via: null,
    segment: fix.segment,
    plannedAltitudeFt: null,
    constraints: fix.constraints ?? [],
  }));
  waypoints.push({
    ident: destination.icao,
    name: null,
    kind: 'airport',
    position: destination.position,
    via: null,
    segment: 'destination',
    plannedAltitudeFt: null,
  });
  const airport = (a: Airport) => ({
    icao: a.icao,
    name: null,
    position: a.position,
    runway: null,
    elevationFt: a.elevationFt,
  });
  return buildFlightPlan({
    id: name,
    source: 'fms',
    importedAt: 0,
    callsign: null,
    origin: airport(origin),
    destination: airport(destination),
    alternate: null,
    cruiseAltitudeFt,
    route: name,
    approach: null,
    waypoints,
  });
}

const EGLL = { icao: 'EGLL', position: { lat: 51.4706, lon: -0.4619 }, elevationFt: 83 };
const LIRF = { icao: 'LIRF', position: { lat: 41.8003, lon: 12.2389 }, elevationFt: 13 };
const LEMD = { icao: 'LEMD', position: { lat: 40.4719, lon: -3.5626 }, elevationFt: 1998 };
const LPPT = { icao: 'LPPT', position: { lat: 38.7813, lon: -9.1359 }, elevationFt: 374 };
const KJFK = { icao: 'KJFK', position: { lat: 40.6398, lon: -73.7789 }, elevationFt: 13 };
const KBOS = { icao: 'KBOS', position: { lat: 42.3656, lon: -71.0096 }, elevationFt: 20 };
const EDDF = { icao: 'EDDF', position: { lat: 50.0333, lon: 8.5706 }, elevationFt: 364 };
const LOWW = { icao: 'LOWW', position: { lat: 48.1103, lon: 16.5697 }, elevationFt: 600 };

const enroute = (...at: readonly number[]): Fix[] =>
  at.map((value, i) => ({ ident: `WPT${String(i + 1)}`, at: value, segment: 'enroute' }));

/** 3 NM per 1,000 ft, plus 10 NM of deceleration to the runway. */
const ruleFromThreshold = (cruiseFt: number, elevationFt: number): number =>
  (3 * (cruiseFt - elevationFt)) / 1_000 + 10;

const total = (plan: FlightPlan): number => plan.totalDistanceNm;

function build(): readonly VnavTestRoute[] {
  const londonRome = route('EGLL-LIRF FL370', EGLL, LIRF, 37_000, enroute(0.2, 0.45, 0.7, 0.9));
  const madridLisbon = route('LEMD-LPPT FL350', LEMD, LPPT, 35_000, enroute(0.3, 0.6, 0.85));
  const newYorkBoston = route('KJFK-KBOS FL250', KJFK, KBOS, 25_000, enroute(0.35, 0.7));

  // Frankfurt-Vienna with a STAR fix at or below FL180 that the idle path would cross higher:
  // the descent starts earlier, 3 NM per 1,000 ft before that fix.
  const frankfurtVienna = route('EDDF-LOWW FL360 STAR FL180', EDDF, LOWW, 36_000, [
    ...enroute(0.25, 0.5),
    {
      ident: 'STAR1',
      at: 0.8,
      segment: 'star',
      constraints: [{ kind: 'altAtOrBelow', altitudeFt: 18_000 }],
    },
    { ident: 'STAR2', at: 0.92, segment: 'star' },
  ]);
  const star1Nm = frankfurtVienna.legs.slice(0, 3).reduce((sum, leg) => sum + leg.distanceNm, 0);

  return [
    {
      name: londonRome.route,
      plan: londonRome,
      referenceTodNm: total(londonRome) - ruleFromThreshold(37_000, LIRF.elevationFt),
    },
    {
      name: madridLisbon.route,
      plan: madridLisbon,
      referenceTodNm: total(madridLisbon) - ruleFromThreshold(35_000, LPPT.elevationFt),
    },
    {
      name: newYorkBoston.route,
      plan: newYorkBoston,
      referenceTodNm: total(newYorkBoston) - ruleFromThreshold(25_000, KBOS.elevationFt),
    },
    {
      name: frankfurtVienna.route,
      plan: frankfurtVienna,
      referenceTodNm: star1Nm - (3 * (36_000 - 18_000)) / 1_000,
    },
  ];
}

export const VNAV_TEST_ROUTES: readonly VnavTestRoute[] = build();
