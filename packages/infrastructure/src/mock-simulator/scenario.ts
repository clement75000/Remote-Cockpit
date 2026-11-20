import { distanceBetween, initialBearing, type GeoPoint } from '@remote-cockpit/domain';
import { LFPG_MOCK_DEPARTURE as DEPARTURE, type MockLeg } from './lfpg-departure';

/**
 * Scripted A32NX flight for the Mock provider, on real Paris-CDG geometry (OpenStreetMap):
 * parked at stand R01, taxi "VIA N B Q Q5" to the holding point of runway 27L, line-up,
 * take-off along the real centreline, then a climb, a turn and a descent. Ground segments
 * follow their path exactly; airborne segments hold heading/speed/vertical-speed targets.
 */
export interface ScenarioSegment {
  readonly name: string;
  readonly durationS: number;
  readonly targetGroundSpeedKt: number;
  readonly verticalSpeedFpm: number;
  readonly turnRateDegPerS: number;
  readonly onGround: boolean;
  /** Ground segments: the polyline the aircraft follows (stops at its end). */
  readonly path?: readonly GeoPoint[];
}

/** LFPG aerodrome elevation. */
export const MOCK_FIELD_ELEVATION_FT = 392;
const KT_TO_MPS = 1852 / 3600;
/** Matches the kinematics' acceleration (kt/s). */
const ACCELERATION_KT_PER_S = 4;

function joinLegs(...legs: readonly (readonly MockLeg[])[]): GeoPoint[] {
  const points: GeoPoint[] = [];
  for (const leg of legs.flat())
    for (const point of leg.points) {
      const last = points.at(-1);
      if (last?.lat !== point.lat || last.lon !== point.lon) points.push(point);
    }
  return points;
}

export function pathLength(path: readonly GeoPoint[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1];
    const b = path[i];
    if (a && b) total += distanceBetween(a, b);
  }
  return total;
}

/** Time to cover a path at `speedKt`, plus the time to accelerate to it. */
const travelTimeS = (path: readonly GeoPoint[], speedKt: number): number =>
  Math.ceil(pathLength(path) / (speedKt * KT_TO_MPS) + speedKt / ACCELERATION_KT_PER_S);

const { takeoff } = DEPARTURE.runway;
const TAXI_PATH = joinLegs(DEPARTURE.taxi);
const LINE_UP_PATH = [...joinLegs(DEPARTURE.lineUp), takeoff.aligned];
const TAKEOFF_PATH = [takeoff.aligned, takeoff.rollEnd];
/** e2e loop: the last ~450 m before the holding point, then past it onto the runway. */
const GROUND_LOOP_PATH = [
  ...joinLegs([{ name: null, points: DEPARTURE.groundLoopStart }], DEPARTURE.lineUp),
  takeoff.aligned,
];

const ground = (
  name: string,
  path: readonly GeoPoint[] | undefined,
  speedKt: number,
  durationS: number,
): ScenarioSegment => ({
  name,
  durationS,
  targetGroundSpeedKt: speedKt,
  verticalSpeedFpm: 0,
  turnRateDegPerS: 0,
  onGround: true,
  ...(path ? { path } : {}),
});

export const MOCK_SCENARIO: readonly ScenarioSegment[] = [
  ground('parked', undefined, 0, 10),
  ground('taxi', TAXI_PATH, 20, travelTimeS(TAXI_PATH, 20)),
  ground('holding point', undefined, 0, 15),
  ground('line-up', LINE_UP_PATH, 10, travelTimeS(LINE_UP_PATH, 10)),
  ground('takeoff roll', TAKEOFF_PATH, 150, 35),
  {
    name: 'climb',
    durationS: 120,
    targetGroundSpeedKt: 250,
    verticalSpeedFpm: 2500,
    turnRateDegPerS: 0,
    onGround: false,
  },
  {
    name: 'level turn',
    durationS: 60,
    targetGroundSpeedKt: 250,
    verticalSpeedFpm: 0,
    turnRateDegPerS: 3,
    onGround: false,
  },
  {
    name: 'descent',
    durationS: 150,
    targetGroundSpeedKt: 220,
    verticalSpeedFpm: -1500,
    turnRateDegPerS: 0,
    onGround: false,
  },
];

/**
 * Ground-only loop for end-to-end tests of the taxi assistant: on taxiway Q, past the holding
 * point of runway 27L onto the runway (a deliberate incursion), a short stop, then the loop
 * restarts. It never stands still for more than 10 s, so the position always changes within
 * any 20 s window. Clearance to use: `GROUND_LOOP_CLEARANCE`.
 */
export const MOCK_GROUND_SCENARIO: readonly ScenarioSegment[] = [
  ground('taxi', GROUND_LOOP_PATH, 15, travelTimeS(GROUND_LOOP_PATH, 15)),
  ground('stopped on runway', undefined, 0, 8),
];
export const GROUND_LOOP_CLEARANCE = DEPARTURE.groundClearance;

/** Where and how the scenario starts: at the start of its first path, facing along it. */
export function scenarioStart(scenario: readonly ScenarioSegment[]): {
  readonly position: GeoPoint;
  readonly headingDeg: number;
} {
  const path = scenario.find((s) => s.path && s.path.length >= 2)?.path;
  const [first, second] = path ?? [];
  if (!first || !second) return { position: DEPARTURE.stand.position, headingDeg: 0 };
  return { position: first, headingDeg: initialBearing(first, second) };
}

export const scenarioDurationS = (scenario: readonly ScenarioSegment[]): number =>
  scenario.reduce((total, segment) => total + segment.durationS, 0);

/** Segment active at `elapsedS`, looping the scenario. */
export function segmentAt(scenario: readonly ScenarioSegment[], elapsedS: number): ScenarioSegment {
  const total = scenarioDurationS(scenario);
  let t = ((elapsedS % total) + total) % total;
  for (const segment of scenario) {
    if (t < segment.durationS) return segment;
    t -= segment.durationS;
  }
  // Unreachable for non-empty scenarios; keeps the return type total.
  const last = scenario.at(-1);
  if (!last) throw new Error('Scenario must not be empty');
  return last;
}
