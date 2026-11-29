import { describe, expect, it } from 'vitest';
import type { FlapsPosition } from '../cockpit';
import { feet, feetPerMinute, knots, timestamp } from '../units';
import {
  CRUISE_AFTER_LEVEL_MS,
  DESCENT_AFTER_MS,
  FLIGHT_PHASES,
  GO_AROUND_AFTER_MS,
  PARKED_AFTER_MS,
  PARKED_WITHOUT_BRAKE_DATA_AFTER_MS,
  advanceFlightPhase,
  flightPhaseOrder,
  initialFlightPhase,
  type FlightPhaseSample,
  type FlightPhaseTracker,
} from './flight-phase';

interface Fly {
  readonly onGround?: boolean;
  readonly gs?: number;
  readonly vs?: number;
  readonly alt?: number;
  readonly flaps?: FlapsPosition | null;
  readonly parkingBrake?: boolean | null;
  readonly pushback?: boolean | null;
  readonly engineRunning?: boolean | null;
}

const sample = (at: number, f: Fly = {}): FlightPhaseSample => ({
  sampledAt: timestamp(at),
  position: {
    onGround: f.onGround ?? true,
    groundSpeed: knots(f.gs ?? 0),
    verticalSpeed: feetPerMinute(f.vs ?? 0),
    altitudeMsl: feet(f.alt ?? 400),
  },
  ...(f.flaps === undefined ? {} : { flaps: f.flaps }),
  ...(f.parkingBrake === undefined ? {} : { parkingBrake: f.parkingBrake }),
  ...(f.pushback === undefined ? {} : { pushback: f.pushback }),
  ...(f.engineRunning === undefined ? {} : { engineRunning: f.engineRunning }),
});

/** Feeds samples one second apart and returns the tracker. */
class Flight {
  tracker: FlightPhaseTracker | null = null;
  at = 0;

  hold(seconds: number, f: Fly): this {
    for (let i = 0; i < seconds; i += 1) {
      this.tracker = advanceFlightPhase(this.tracker, sample(this.at, f));
      this.at += 1_000;
    }
    return this;
  }

  get phase() {
    return this.tracker?.phase;
  }
}

const airborne = (f: Fly): Fly => ({ onGround: false, gs: 250, ...f });

describe('flight phase', () => {
  it('orders the phases along the flight', () => {
    expect(flightPhaseOrder('preflight')).toBe(0);
    expect(flightPhaseOrder('parked')).toBe(FLIGHT_PHASES.length - 1);
  });

  it('infers the phase of a first sample', () => {
    expect(initialFlightPhase(sample(0))).toBe('preflight');
    expect(initialFlightPhase(sample(0, { gs: 15 }))).toBe('taxiOut');
    expect(initialFlightPhase(sample(0, { gs: 120 }))).toBe('takeoff');
    expect(initialFlightPhase(sample(0, airborne({ vs: 2000, alt: 8000 })))).toBe('climb');
    expect(initialFlightPhase(sample(0, airborne({ alt: 35000 })))).toBe('cruise');
    expect(initialFlightPhase(sample(0, airborne({ vs: -1500, alt: 20000 })))).toBe('descent');
    expect(initialFlightPhase(sample(0, airborne({ vs: -800, alt: 6000 })))).toBe('approach');
    expect(initialFlightPhase(sample(0, airborne({ vs: -800, alt: 15000, flaps: '1' })))).toBe(
      'approach',
    );
  });

  it('follows a whole flight, gate to gate', () => {
    const flight = new Flight();
    const seen: string[] = [];
    const record = () => {
      const phase = flight.phase;
      if (phase && seen.at(-1) !== phase) seen.push(phase);
    };
    const step = (seconds: number, f: Fly) => {
      for (let i = 0; i < seconds; i += 1) {
        flight.hold(1, f);
        record();
      }
    };
    step(60, { parkingBrake: true }); // at the gate
    step(2, { gs: 1, parkingBrake: false }); // pushback creep is not a taxi
    step(120, { gs: 18, parkingBrake: false });
    step(25, { gs: 140, flaps: '1' }); // take-off roll
    step(10, airborne({ gs: 160, vs: 2500, alt: 900, flaps: '1' })); // below 1000 ft AGL
    step(300, airborne({ vs: 2500, alt: 5000, flaps: '0' }));
    step(30, airborne({ alt: 10000 })); // a short level-off stays a climb
    expect(flight.phase).toBe('climb');
    step(200, airborne({ vs: 2000, alt: 20000 }));
    step(CRUISE_AFTER_LEVEL_MS / 1000 + 5, airborne({ alt: 36000 }));
    step(DESCENT_AFTER_MS / 1000 + 5, airborne({ vs: -2000, alt: 30000 }));
    step(5, airborne({ vs: -1500, alt: 9500 }));
    step(5, airborne({ vs: -800, alt: 3000, flaps: '3' }));
    step(10, { gs: 120, flaps: 'full' }); // rollout
    step(60, { gs: 15, flaps: '0' });
    step(PARKED_AFTER_MS / 1000 + 2, { parkingBrake: true });
    expect(seen).toEqual([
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
    ]);
  });

  it('measures the take-off height from the runway it started on', () => {
    const flight = new Flight().hold(1, { gs: 15, alt: 5400 }).hold(5, { gs: 140, alt: 5400 });
    expect(flight.tracker?.fieldElevationFt).toBe(5400);
    flight.hold(5, airborne({ vs: 2000, alt: 6000 })); // 600 ft above a high field
    expect(flight.phase).toBe('takeoff');
    flight.hold(1, airborne({ vs: 2000, alt: 6500 }));
    expect(flight.phase).toBe('climb');
  });

  it('taxis out again after a rejected take-off', () => {
    const flight = new Flight().hold(2, { gs: 15 }).hold(5, { gs: 100 });
    expect(flight.phase).toBe('takeoff');
    flight.hold(1, { gs: 20 });
    expect(flight.phase).toBe('taxiOut');
  });

  it('treats a touchdown before 1000 ft as a landing', () => {
    const flight = new Flight().hold(2, { gs: 15 }).hold(5, { gs: 140 });
    flight.hold(3, airborne({ vs: 500, alt: 600 }));
    expect(flight.tracker?.liftedOff).toBe(true);
    flight.hold(1, { gs: 20 });
    expect(flight.phase).toBe('taxiIn');
  });

  it('climbs again on a go-around', () => {
    const flight = new Flight().hold(1, airborne({ vs: -800, alt: 2500, flaps: '3' }));
    expect(flight.phase).toBe('approach');
    flight.hold(1, airborne({ vs: -700, alt: 2000, flaps: 'full' }));
    expect(flight.phase).toBe('landing');
    flight.hold(GO_AROUND_AFTER_MS / 1000 - 1, airborne({ vs: 2000, alt: 2500, flaps: '3' }));
    expect(flight.phase).toBe('landing');
    flight.hold(2, airborne({ vs: 2000, alt: 3000, flaps: '3' }));
    expect(flight.phase).toBe('climb');
  });

  it('goes around from the approach, too', () => {
    const flight = new Flight().hold(1, airborne({ vs: -800, alt: 2500, flaps: '1' }));
    flight.hold(GO_AROUND_AFTER_MS / 1000 + 1, airborne({ vs: 2000, alt: 3000, flaps: '1' }));
    expect(flight.phase).toBe('climb');
  });

  it('descends straight from the climb when the level-off never comes', () => {
    const flight = new Flight().hold(1, airborne({ vs: 2000, alt: 12000 }));
    flight.hold(DESCENT_AFTER_MS / 1000 + 1, airborne({ vs: -1500, alt: 11000 }));
    expect(flight.phase).toBe('descent');
  });

  it('waits longer to call parked without parking brake data', () => {
    const flight = new Flight().hold(1, { gs: 15 }).hold(3, { gs: 120 });
    flight.hold(3, airborne({ vs: 1500, alt: 2000 })).hold(2, { gs: 15 }); // circuit
    expect(flight.phase).toBe('taxiIn');
    flight.hold(PARKED_AFTER_MS / 1000 + 2, {});
    expect(flight.phase).toBe('taxiIn');
    flight.hold(PARKED_WITHOUT_BRAKE_DATA_AFTER_MS / 1000, {});
    expect(flight.phase).toBe('parked');
  });

  it('never calls parked with the parking brake released', () => {
    const flight = new Flight().hold(1, { gs: 15 }).hold(3, { gs: 120 });
    flight.hold(3, airborne({ vs: 1500, alt: 2000 })).hold(2, { gs: 15 });
    flight.hold(PARKED_WITHOUT_BRAKE_DATA_AFTER_MS / 1000 + 5, { parkingBrake: false });
    expect(flight.phase).toBe('taxiIn');
  });

  it('stays in pre-flight while the tug pushes back, engines starting or not', () => {
    const flight = new Flight().hold(10, { parkingBrake: true });
    flight.hold(30, { gs: 4, parkingBrake: false, pushback: true, engineRunning: false });
    flight.hold(30, { gs: 4, parkingBrake: false, pushback: true, engineRunning: true });
    expect(flight.phase).toBe('preflight');
    flight.hold(60, { parkingBrake: true, pushback: false, engineRunning: true }); // tug away
    expect(flight.phase).toBe('preflight');
    flight.hold(1, { gs: 10, parkingBrake: false, pushback: false, engineRunning: true });
    expect(flight.phase).toBe('taxiOut');
  });

  it('does not taxi out without an engine running', () => {
    const flight = new Flight().hold(1, {});
    flight.hold(5, { gs: 5, engineRunning: false }); // towed
    expect(flight.phase).toBe('preflight');
    flight.hold(1, { gs: 5, engineRunning: true });
    expect(flight.phase).toBe('taxiOut');
  });

  it('calls a first sample under pushback pre-flight', () => {
    expect(initialFlightPhase(sample(0, { gs: 4, pushback: true }))).toBe('preflight');
    expect(initialFlightPhase(sample(0, { gs: 4, engineRunning: false }))).toBe('preflight');
    expect(initialFlightPhase(sample(0, { gs: 4, pushback: false }))).toBe('taxiOut');
  });

  it('departs again from parked', () => {
    const parked = (): FlightPhaseTracker => ({
      ...advanceFlightPhase(null, sample(0)),
      phase: 'parked',
    });
    const flight = new Flight();
    flight.tracker = parked();
    flight.hold(1, { gs: 10 });
    expect(flight.phase).toBe('taxiOut');
    flight.tracker = parked();
    flight.hold(1, { gs: 60 });
    expect(flight.phase).toBe('takeoff');
  });

  it('recovers when the aircraft is airborne in a ground phase', () => {
    const flight = new Flight().hold(1, {});
    flight.hold(1, airborne({ alt: 30000 }));
    expect(flight.phase).toBe('cruise');
  });

  it('starts a take-off from the air with an unknown field elevation', () => {
    const flight = new Flight();
    flight.tracker = advanceFlightPhase(null, sample(0, { gs: 120 }));
    expect(flight.tracker.fieldElevationFt).toBe(400);
    flight.tracker = { ...flight.tracker, fieldElevationFt: null };
    flight.hold(1, airborne({ vs: 1500, alt: 500 }));
    expect(flight.phase).toBe('climb');
  });
});
