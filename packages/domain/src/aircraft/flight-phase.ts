import type { FlapsPosition } from '../cockpit/cockpit-state';
import type { Timestamp } from '../units';
import {
  LEVEL_VERTICAL_SPEED_FPM,
  PARKED_MAX_GROUND_SPEED_KT,
  TAXI_MAX_GROUND_SPEED_KT,
} from './flight-regime';
import type { PositionState } from './state';

/**
 * Procedural flight phase (docs §6.3). Unlike the `FlightRegime`, it needs history: taxi-out and
 * taxi-in look the same in one sample, and so do a level-off in the climb and the cruise. It
 * selects the checklist that is due (Phase 8). Derived here, never read from the aircraft.
 */
export const FLIGHT_PHASES = [
  'preflight',
  'taxiOut',
  'takeoff',
  'climb',
  'cruise',
  'descent',
  'approach',
  'landing',
  'taxiIn',
  'parked',
] as const;
export type FlightPhase = (typeof FLIGHT_PHASES)[number];

/** Position in the flight sequence: `preflight` = 0 … `parked` = 9. */
export const flightPhaseOrder = (phase: FlightPhase): number => FLIGHT_PHASES.indexOf(phase);

/** One input sample. Cockpit cues are optional: without them the tracker uses timing only. */
export interface FlightPhaseSample {
  readonly sampledAt: Timestamp;
  readonly position: Pick<
    PositionState,
    'onGround' | 'groundSpeed' | 'verticalSpeed' | 'altitudeMsl'
  >;
  /** FLAPS lever, when the cockpit is read. */
  readonly flaps?: FlapsPosition | null;
  readonly parkingBrake?: boolean | null;
  /** A pushback tug is pushing the aircraft, when the cockpit is read. */
  readonly pushback?: boolean | null;
  /** At least one engine is running, when the cockpit is read. */
  readonly engineRunning?: boolean | null;
}

export interface FlightPhaseTracker {
  readonly phase: FlightPhase;
  /** Elevation where the take-off roll started (ft MSL); climb height is measured from it. */
  readonly fieldElevationFt: number | null;
  /** The aircraft left the ground in this take-off (a stop on the runway is then not a reject). */
  readonly liftedOff: boolean;
  /** Since when each trend has lasted without interruption (`null`: not now). */
  readonly levelSince: Timestamp | null;
  readonly descendingSince: Timestamp | null;
  readonly climbingSince: Timestamp | null;
  readonly stationarySince: Timestamp | null;
}

/** Above this ground speed the aircraft is taxiing (below: pushback creep, wind, noise). */
export const TAXI_MIN_GROUND_SPEED_KT = 3;
/** Height above the departure field at which the take-off phase ends. */
export const TAKEOFF_PHASE_HEIGHT_FT = 1_000;
/** Level flight held this long is the cruise; a climb with a short level-off stays a climb. */
export const CRUISE_AFTER_LEVEL_MS = 60_000;
/** A sustained descent this long starts the descent phase (not a turbulence dip). */
export const DESCENT_AFTER_MS = 20_000;
/** Below this altitude, or with flaps out, a descent becomes the approach. */
export const APPROACH_BELOW_FT = 10_000;
/** Climbing faster than this for `GO_AROUND_AFTER_MS` in approach or landing is a go-around. */
export const GO_AROUND_CLIMB_FPM = 1_000;
export const GO_AROUND_AFTER_MS = 10_000;
/** Stopped this long after landing, with the parking brake set, is parked. */
export const PARKED_AFTER_MS = 30_000;
/** Without cockpit data the parking brake is unknown: wait longer instead. */
export const PARKED_WITHOUT_BRAKE_DATA_AFTER_MS = 60_000;

const GROUND_PHASES: readonly FlightPhase[] = ['preflight', 'taxiOut', 'taxiIn', 'parked'];
const LANDING_FLAPS: readonly (FlapsPosition | null | undefined)[] = ['3', 'full'];

const since = (holds: boolean, previous: Timestamp | null, now: Timestamp): Timestamp | null =>
  holds ? (previous ?? now) : null;

const lasted = (start: Timestamp | null, now: Timestamp, ms: number): boolean =>
  start !== null && now - start >= ms;

/**
 * Moving on the ground at taxi speed, but not taxiing under the aircraft's own power: the tug is
 * pushing it back, or no engine runs. Engines are often started during the push, so the pushback
 * stays part of the pre-flight (its checklists stay due). Unknown cues never hold the taxi back.
 */
const pushedNotTaxiing = (sample: FlightPhaseSample): boolean =>
  sample.pushback === true || sample.engineRunning === false;

/** The phase of a first sample, with no history (start-up mid-flight, or a new flight). */
export function initialFlightPhase(sample: FlightPhaseSample): FlightPhase {
  const { onGround, groundSpeed, verticalSpeed, altitudeMsl } = sample.position;
  if (onGround) {
    if (groundSpeed < TAXI_MIN_GROUND_SPEED_KT) return 'preflight';
    if (groundSpeed < TAXI_MAX_GROUND_SPEED_KT && pushedNotTaxiing(sample)) return 'preflight';
    return groundSpeed < TAXI_MAX_GROUND_SPEED_KT ? 'taxiOut' : 'takeoff';
  }
  if (verticalSpeed > LEVEL_VERTICAL_SPEED_FPM) return 'climb';
  if (verticalSpeed < -LEVEL_VERTICAL_SPEED_FPM) {
    return altitudeMsl < APPROACH_BELOW_FT || (sample.flaps ?? '0') !== '0'
      ? 'approach'
      : 'descent';
  }
  return 'cruise';
}

function trends(previous: FlightPhaseTracker | null, sample: FlightPhaseSample) {
  const { onGround, groundSpeed, verticalSpeed } = sample.position;
  const now = sample.sampledAt;
  return {
    levelSince: since(
      !onGround && Math.abs(verticalSpeed) <= LEVEL_VERTICAL_SPEED_FPM,
      previous?.levelSince ?? null,
      now,
    ),
    descendingSince: since(
      !onGround && verticalSpeed < -LEVEL_VERTICAL_SPEED_FPM,
      previous?.descendingSince ?? null,
      now,
    ),
    climbingSince: since(
      !onGround && verticalSpeed > GO_AROUND_CLIMB_FPM,
      previous?.climbingSince ?? null,
      now,
    ),
    stationarySince: since(
      onGround && groundSpeed < PARKED_MAX_GROUND_SPEED_KT,
      previous?.stationarySince ?? null,
      now,
    ),
  };
}

type Trends = ReturnType<typeof trends>;

function isParked(sample: FlightPhaseSample, t: Trends): boolean {
  const now = sample.sampledAt;
  if (sample.parkingBrake === false) return false;
  return sample.parkingBrake === true
    ? lasted(t.stationarySince, now, PARKED_AFTER_MS)
    : lasted(t.stationarySince, now, PARKED_WITHOUT_BRAKE_DATA_AFTER_MS);
}

/** The next phase on the ground. */
function onGroundPhase(
  phase: FlightPhase,
  sample: FlightPhaseSample,
  t: Trends,
  liftedOff: boolean,
): FlightPhase {
  const gs = sample.position.groundSpeed;
  const rolling = gs >= TAXI_MAX_GROUND_SPEED_KT;
  switch (phase) {
    case 'preflight':
    case 'parked':
      if (rolling) return 'takeoff';
      return gs >= TAXI_MIN_GROUND_SPEED_KT && !pushedNotTaxiing(sample) ? 'taxiOut' : phase;
    case 'taxiOut':
      return rolling ? 'takeoff' : phase;
    case 'takeoff':
      if (rolling) return phase;
      return liftedOff ? 'taxiIn' : 'taxiOut'; // a rejected take-off taxis out again
    case 'climb':
    case 'cruise':
    case 'descent':
    case 'approach':
    case 'landing':
      return rolling ? 'landing' : 'taxiIn'; // touchdown
    case 'taxiIn':
      return isParked(sample, t) ? 'parked' : phase;
  }
}

/** The next phase in the air. */
function airbornePhase(
  phase: FlightPhase,
  sample: FlightPhaseSample,
  t: Trends,
  fieldElevationFt: number | null,
): FlightPhase {
  const now = sample.sampledAt;
  const { altitudeMsl } = sample.position;
  const flapsOut = (sample.flaps ?? '0') !== '0';
  const goAround = lasted(t.climbingSince, now, GO_AROUND_AFTER_MS);
  switch (phase) {
    case 'preflight':
    case 'taxiOut':
    case 'taxiIn':
    case 'parked':
      // Airborne without a take-off roll seen (samples missed, or a flight loaded in the air).
      return initialFlightPhase(sample);
    case 'takeoff':
      return fieldElevationFt === null || altitudeMsl - fieldElevationFt >= TAKEOFF_PHASE_HEIGHT_FT
        ? 'climb'
        : phase;
    case 'climb':
      if (lasted(t.levelSince, now, CRUISE_AFTER_LEVEL_MS)) return 'cruise';
      return lasted(t.descendingSince, now, DESCENT_AFTER_MS) ? 'descent' : phase;
    case 'cruise':
      return lasted(t.descendingSince, now, DESCENT_AFTER_MS) ? 'descent' : phase;
    case 'descent':
      return altitudeMsl < APPROACH_BELOW_FT || flapsOut ? 'approach' : phase;
    case 'approach':
      if (goAround) return 'climb';
      return LANDING_FLAPS.includes(sample.flaps) ? 'landing' : phase;
    case 'landing':
      return goAround ? 'climb' : phase;
  }
}

/**
 * Advances the tracker with one sample (pure). Pass `null` for the first sample of a flight.
 * Transitions follow the flight sequence; the only backward steps are a rejected take-off
 * (taxi-out again), a go-around (climb again) and a new departure after parking.
 */
export function advanceFlightPhase(
  previous: FlightPhaseTracker | null,
  sample: FlightPhaseSample,
): FlightPhaseTracker {
  const t = trends(previous, sample);
  const { onGround, altitudeMsl } = sample.position;
  if (!previous) {
    const phase = initialFlightPhase(sample);
    return {
      phase,
      fieldElevationFt: phase === 'takeoff' ? altitudeMsl : null,
      liftedOff: false,
      ...t,
    };
  }
  const phase = onGround
    ? onGroundPhase(previous.phase, sample, t, previous.liftedOff)
    : airbornePhase(previous.phase, sample, t, previous.fieldElevationFt);

  const startsTakeoff = phase === 'takeoff' && previous.phase !== 'takeoff';
  const fieldElevationFt = startsTakeoff
    ? onGround
      ? altitudeMsl
      : null
    : GROUND_PHASES.includes(phase)
      ? null
      : previous.fieldElevationFt;
  const liftedOff = phase === 'takeoff' && ((!startsTakeoff && previous.liftedOff) || !onGround);
  return { phase, fieldElevationFt, liftedOff, ...t };
}
