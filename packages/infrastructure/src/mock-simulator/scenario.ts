/**
 * Scripted A32NX flight for the Mock provider: pushback-free departure from LFPG, a short circuit
 * and a return. Each segment holds targets; the kinematics model eases towards them.
 */
export interface ScenarioSegment {
  readonly name: string;
  readonly durationS: number;
  readonly targetGroundSpeedKt: number;
  readonly verticalSpeedFpm: number;
  readonly turnRateDegPerS: number;
  readonly onGround: boolean;
}

export const LFPG_START = {
  lat: 49.00969,
  lon: 2.54795,
  altitudeFt: 392,
  headingDeg: 268,
} as const;

export const MOCK_SCENARIO: readonly ScenarioSegment[] = [
  {
    name: 'parked',
    durationS: 10,
    targetGroundSpeedKt: 0,
    verticalSpeedFpm: 0,
    turnRateDegPerS: 0,
    onGround: true,
  },
  {
    name: 'taxi',
    durationS: 40,
    targetGroundSpeedKt: 15,
    verticalSpeedFpm: 0,
    turnRateDegPerS: 0,
    onGround: true,
  },
  {
    name: 'taxi turn',
    durationS: 20,
    targetGroundSpeedKt: 10,
    verticalSpeedFpm: 0,
    turnRateDegPerS: 4.5,
    onGround: true,
  },
  {
    name: 'taxi',
    durationS: 30,
    targetGroundSpeedKt: 15,
    verticalSpeedFpm: 0,
    turnRateDegPerS: 0,
    onGround: true,
  },
  {
    name: 'takeoff roll',
    durationS: 35,
    targetGroundSpeedKt: 150,
    verticalSpeedFpm: 0,
    turnRateDegPerS: 0,
    onGround: true,
  },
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
 * Ground-only loop for end-to-end tests of the taxi assistant: the same stand, taxiways and
 * line-up as the flight (so the mock airport matches), then the aircraft stops just past the
 * holding point on the runway, and the loop restarts from the stand after 108 s. No standstill
 * lasts more than 10 s, so the position always changes within any 20 s window.
 */
export const MOCK_GROUND_SCENARIO: readonly ScenarioSegment[] = [
  ...MOCK_SCENARIO.slice(0, 4),
  {
    name: 'stopped on runway',
    durationS: 8,
    targetGroundSpeedKt: 0,
    verticalSpeedFpm: 0,
    turnRateDegPerS: 0,
    onGround: true,
  },
];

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
