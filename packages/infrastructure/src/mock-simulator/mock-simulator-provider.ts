import { err, ok, type Result } from '@remote-cockpit/shared';
import type {
  Cancel,
  Clock,
  ISimulatorProvider,
  ProviderError,
  ProviderEvent,
  ProviderStatus,
  Scheduler,
  Unsubscribe,
} from '@remote-cockpit/application';
import {
  FLAPS_SURFACE,
  GEAR_LEG_IDS,
  landingGear,
  degreesTrue,
  percent,
  feet,
  feetPerMinute,
  kilograms,
  knots,
  type AircraftCommand,
  type CockpitState,
  type AircraftCapabilities,
  type AircraftState,
  type ConnectionStatus,
  type DoorId,
  type GroundServiceId,
  CAMERA_TRAVEL_PLAN_BY_ID,
  travelPlanDurationSec,
  withHold,
} from '@remote-cockpit/domain';
import { initialKinematicState, step, type KinematicState } from './kinematics';
import { applyMockCommand, initialMockCockpit, mockFirePanel, seededRandom } from './mock-cockpit';
import {
  INITIAL_MOCK_LOAD,
  boardingDone,
  refuelDone,
  stepMockLoad,
  toMockAircraftLoad,
  type MockLoad,
} from './mock-load';
import { mockTraffic } from './mock-traffic';
import { MOCK_SCENARIO, segmentAt, type ScenarioSegment } from './scenario';

export interface MockSimulatorOptions {
  readonly scheduler: Scheduler;
  readonly clock: Clock;
  /** Samples per second (default 10). */
  readonly sampleRateHz?: number;
  readonly scenario?: readonly ScenarioSegment[];
  /**
   * Scenario seconds per real second (default 1). Above 1 the aircraft moves through its script
   * faster, at the same sample rate and command latency: e2e tests then wait less for it.
   */
  readonly timeScale?: number;
  /**
   * Simulated command latency (send → aircraft reacts), drawn uniformly from this range with a
   * fixed seed. Default 30-100 ms, a typical SimConnect round trip.
   */
  readonly commandLatencyMs?: { readonly min: number; readonly max: number };
  readonly seed?: number;
}

/** Spool-up and door travel times of the simulated aircraft. */
const ENGINE_START_MS = 3_000;
const APU_START_MS = 15_000;
const DOOR_TRAVEL_MS = 5_000;
/** A ground vehicle driving to the aircraft or away from it. */
const GROUND_SERVICE_MS = 5_000;
/** The pushback tug driving up to the nose wheel, or away from it. */
const TUG_TRANSIT_MS = 3_000;
/** The door a docked jet bridge or truck opens, as the simulator does. */
const SERVICE_DOORS: Readonly<Record<Exclude<GroundServiceId, 'gpu'>, DoorId>> = {
  jetway: 'main',
  baggage: 'cargo',
  catering: 'catering',
};
/** Landing gear extension or retraction, about as long as the A320's. */
const GEAR_TRAVEL_MS = 8_000;
/** Flaps from retracted to FULL. */
const FLAPS_FULL_TRAVEL_MS = 16_000;
/** Moving surfaces are re-sampled at the rate the systems channel delivers them (4 Hz). */
const TRAVEL_STEP_MS = 250;

/** One step from `from` towards `to`, never past it. */
const towards = (from: number, to: number, step: number): number =>
  Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step;
/** How long a CALLS pushbutton stays held. */
const CALL_HOLD_MS = 500;
/** How long a fire TEST pushbutton stays held (as the A32NX profile holds it). */
const FIRE_TEST_HOLD_MS = 3_000;
/** IDENT squawks for about 18 s, then resets by itself. */
const IDENT_MS = 18_000;

const MOCK_CAPABILITIES: AircraftCapabilities = {
  aircraftType: 'FBW_A32NX',
  capabilities: new Set([
    'fcu',
    'autopilot',
    'lighting',
    'engines',
    'apu',
    'radios',
    'doors',
    'groundServices',
    'pushback',
    'brakes',
    'mcdu',
    'fuelSystem',
    'elecSystem',
    'bleedSystem',
    'overhead',
    'efis',
    'flightControls',
    'boarding',
    'camera',
  ]),
};

const MOCK_TITLE = 'FlyByWire A320neo (LEAP) [MOCK]';

/**
 * Simulated A32NX flying a scripted scenario, for development, demos and e2e tests without a
 * simulator (docs/architecture/13-simulator-integration.md §17.6). Deterministic: time comes
 * only from the injected scheduler.
 */
export class MockSimulatorProvider implements ISimulatorProvider {
  readonly id = 'mock' as const;
  private connection: ConnectionStatus = 'disconnected';
  private readonly listeners = new Set<(event: ProviderEvent) => void>();
  private cancelSampling: Cancel | null = null;
  private kinematics: KinematicState;
  /** Segment of the previous tick: a new segment starts its path from the beginning. */
  private currentSegment: ScenarioSegment | null = null;
  private elapsedS = 0;
  private ticks = 0;
  private readonly periodMs: number;
  private readonly timeScale: number;
  private readonly scenario: readonly ScenarioSegment[];
  private cockpit: CockpitState;
  private load: MockLoad = INITIAL_MOCK_LOAD;
  private readonly random: () => number;
  /** Counts travelling plans: a plan ends on its own only if no other one started since. */
  private travels = 0;
  /** Command reactions and spool-ups in progress; cancelled on disconnect. */
  private readonly timers = new Set<Cancel>();

  constructor(private readonly options: MockSimulatorOptions) {
    this.periodMs = 1000 / (options.sampleRateHz ?? 10);
    this.timeScale = options.timeScale ?? 1;
    this.scenario = options.scenario ?? MOCK_SCENARIO;
    this.kinematics = initialKinematicState(this.scenario);
    this.cockpit = initialMockCockpit(options.clock.now());
    this.random = seededRandom(options.seed ?? 7);
  }

  connect(signal?: AbortSignal): Promise<Result<void, ProviderError>> {
    if (signal?.aborted) return Promise.resolve(err({ kind: 'aborted' }));
    if (this.connection === 'connected') return Promise.resolve(ok(undefined));
    this.setConnection('connecting');
    this.setConnection('connected');
    this.emit({
      type: 'aircraft.detected',
      aircraft: {
        identity: { typeId: 'FBW_A32NX', title: MOCK_TITLE },
        capabilities: MOCK_CAPABILITIES,
      },
    });
    this.cancelSampling = this.options.scheduler.setInterval(() => {
      this.tick();
    }, this.periodMs);
    this.emit({ type: 'aircraft.stateSampled', state: this.toState() });
    this.publishCockpit();
    this.publishLoad();
    return Promise.resolve(ok(undefined));
  }

  /** The simulated aircraft reacts after a short, varied latency, like a real SimConnect link. */
  execute(command: AircraftCommand): Promise<Result<void, ProviderError>> {
    if (this.connection !== 'connected')
      return Promise.resolve(
        err({
          kind: 'unreachable',
          transport: 'simulator',
          detail: 'Mock simulator not connected',
        }),
      );
    const { min, max } = this.options.commandLatencyMs ?? { min: 30, max: 100 };
    this.after(min + this.random() * (max - min), () => {
      this.react(command);
    });
    return Promise.resolve(ok(undefined));
  }

  private react(command: AircraftCommand): void {
    this.cockpit = applyMockCommand(this.cockpit, command, this.toState().position);
    this.publishCockpit();
    const update = (change: (state: CockpitState) => CockpitState) => {
      this.cockpit = change(this.cockpit);
      this.publishCockpit();
    };
    // Slow processes finish later; everything else is complete at once.
    if (command.type === 'camera.travel') {
      // Like the simulator, the pilot's view comes back when the plan is over.
      const travel = (this.travels += 1);
      const plan = withHold(CAMERA_TRAVEL_PLAN_BY_ID[command.plan], command.holdSec);
      this.after(travelPlanDurationSec(plan) * 1000, () => {
        if (travel === this.travels && this.cockpit.camera?.view?.type !== 'pilot')
          update((s) =>
            applyMockCommand(s, { type: 'camera.stopTravel' }, this.toState().position),
          );
      });
    } else if (command.type === 'engine.master' && command.on) {
      const key = command.engine === 1 ? 'engine1' : 'engine2';
      this.after(ENGINE_START_MS, () => {
        update((s) =>
          s.engines[key].master
            ? {
                ...s,
                engines: {
                  ...s.engines,
                  [key]: { master: true, state: 'running', n1: percent(19.5) },
                },
              }
            : s,
        );
      });
    } else if (command.type === 'apu.start') {
      this.after(APU_START_MS, () => {
        update((s) =>
          s.apu.master && s.apu.startPushed
            ? { ...s, apu: { ...s.apu, startPushed: false, available: true } }
            : s,
        );
      });
    } else if (command.type === 'calls.press') {
      this.after(CALL_HOLD_MS, () => {
        update((s) => ({
          ...s,
          overhead: { ...s.overhead, calls: { ...s.overhead.calls, [command.call]: false } },
        }));
      });
    } else if (command.type === 'fire.test') {
      this.after(FIRE_TEST_HOLD_MS, () => {
        update((s) => ({
          ...s,
          firePanel: mockFirePanel(s.firePanel, s.fire),
          // The FIRE warning ends with the test: MASTER WARN goes out unless ANN LT TEST holds it.
          masterLights: { ...s.masterLights, warning: s.lighting.annunciator === 'test' },
        }));
      });
    } else if (command.type === 'press.manVs') {
      this.after(CALL_HOLD_MS, () => {
        update((s) => ({
          ...s,
          overhead: { ...s.overhead, cabinPressure: { ...s.overhead.cabinPressure, manVs: null } },
        }));
      });
    } else if (command.type === 'transponder.ident') {
      this.after(IDENT_MS, () => {
        update((s) => ({ ...s, radios: { ...s.radios, atc: { ...s.radios.atc, ident: false } } }));
      });
    } else if (command.type === 'flaps.set') {
      // The surface travels to the lever's position (1+F for CONF 1), sample by sample.
      const target = FLAPS_SURFACE[command.position].at(-1) ?? 0;
      this.travel((s) => {
        if (s.flightControls.flaps !== command.position) return null;
        const now = s.flightControls.flapsSurface;
        const next = towards(now, target, (100 * TRAVEL_STEP_MS) / FLAPS_FULL_TRAVEL_MS);
        return next === now
          ? null
          : { ...s, flightControls: { ...s.flightControls, flapsSurface: percent(next) } };
      });
    } else if (command.type === 'gear.lever') {
      // Each leg swings on its own; the nose gear is a little quicker than the mains.
      const target = command.down ? 100 : 0;
      this.travel((s) => {
        const gear = s.flightControls.landingGear;
        if (gear.leverDown !== command.down) return null;
        const step = (100 * TRAVEL_STEP_MS) / GEAR_TRAVEL_MS;
        const next = {
          nose: towards(gear.extension.nose, target, step * 1.15),
          left: towards(gear.extension.left, target, step),
          right: towards(gear.extension.right, target, step),
        };
        if (GEAR_LEG_IDS.every((leg) => next[leg] === gear.extension[leg])) return null;
        return {
          ...s,
          flightControls: { ...s.flightControls, landingGear: landingGear(command.down, next) },
        };
      });
    } else if (command.type === 'door.set') {
      const position = command.open ? 'open' : 'closed';
      this.after(DOOR_TRAVEL_MS, () => {
        update((s) => ({
          ...s,
          ground: { ...s.ground, doors: { ...s.ground.doors, [command.door]: position } },
        }));
      });
    } else if (command.type === 'groundService.toggle') {
      const { service } = command;
      this.after(GROUND_SERVICE_MS, () => {
        update((s) => {
          if (service === 'gpu') {
            const available = !s.overhead.externalPower.available;
            return {
              ...s,
              overhead: {
                ...s.overhead,
                externalPower: { available, on: available && s.overhead.externalPower.on },
              },
            };
          }
          const door = SERVICE_DOORS[service];
          const position = s.ground.doors[door] === 'closed' ? 'open' : 'closed';
          return { ...s, ground: { ...s.ground, doors: { ...s.ground.doors, [door]: position } } };
        });
      });
    } else if (command.type === 'pushback.tug') {
      const status = command.attached ? 'attached' : 'none';
      this.after(TUG_TRANSIT_MS, () => {
        update((s) =>
          s.ground.pushback === command.attached && s.ground.tug.status === 'inTransit'
            ? { ...s, ground: { ...s.ground, tug: { ...s.ground.tug, status } } }
            : s,
        );
      });
    }
  }

  /**
   * A slow movement, sampled like the simulator streams it: `step` gives the next state, or
   * `null` once arrived (or overtaken by another command), every TRAVEL_STEP_MS.
   */
  private travel(step: (state: CockpitState) => CockpitState | null): void {
    this.after(TRAVEL_STEP_MS, () => {
      const next = step(this.cockpit);
      if (!next) return;
      this.cockpit = next;
      this.publishCockpit();
      this.travel(step);
    });
  }

  private after(delayMs: number, callback: () => void): void {
    const cancel = this.options.scheduler.setTimeout(() => {
      this.timers.delete(cancel);
      callback();
    }, delayMs);
    this.timers.add(cancel);
  }

  private publishLoad(): void {
    const mass = this.cockpit.loading?.passengerMass ?? kilograms(84);
    this.emit({
      type: 'aircraft.loadSampled',
      load: toMockAircraftLoad(this.load, mass, this.options.clock.now()),
    });
  }

  /** Boards and refuels towards the loadsheet; loading stops by itself once complete. */
  private stepLoading(dtS: number): void {
    const loading = this.cockpit.loading;
    if (!loading || (!loading.boardingActive && !loading.refuelActive)) return;
    this.load = stepMockLoad(this.load, loading, dtS);
    const boardingActive = loading.boardingActive && !boardingDone(this.load, loading);
    const refuelActive = loading.refuelActive && !refuelDone(this.load, loading);
    if (boardingActive !== loading.boardingActive || refuelActive !== loading.refuelActive) {
      this.cockpit = { ...this.cockpit, loading: { ...loading, boardingActive, refuelActive } };
      this.publishCockpit();
    }
  }

  private publishCockpit(): void {
    this.cockpit = { ...this.cockpit, sampledAt: this.options.clock.now() };
    this.emit({ type: 'aircraft.cockpitSampled', state: this.cockpit });
  }

  disconnect(): Promise<void> {
    this.cancelSampling?.();
    this.cancelSampling = null;
    for (const cancel of this.timers) cancel();
    this.timers.clear();
    this.setConnection('disconnected');
    return Promise.resolve();
  }

  status(): ProviderStatus {
    return {
      connection: this.connection,
      transports: {},
      simulatorVersion: this.connection === 'disconnected' ? null : 'unknown',
    };
  }

  onEvent(listener: (event: ProviderEvent) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private tick(): void {
    const dtS = (this.periodMs / 1000) * this.timeScale;
    const segment = segmentAt(this.scenario, this.elapsedS);
    this.elapsedS += dtS;
    if (segment !== this.currentSegment) {
      this.kinematics = { ...this.kinematics, pathM: 0 };
      this.currentSegment = segment;
    }
    // Restart the scenario from its start once it has looped.
    if (this.elapsedS % this.scenarioLength() < dtS) {
      this.kinematics = initialKinematicState(this.scenario);
      this.currentSegment = null;
    } else {
      this.kinematics = step(this.kinematics, segment, dtS);
    }
    this.emit({ type: 'aircraft.stateSampled', state: this.toState() });
    // Traffic every 2 s, like the SimConnect transport.
    this.ticks += 1;
    if (this.ticks % Math.max(1, Math.round(2_000 / this.periodMs)) === 0)
      this.emit({ type: 'traffic.updated', targets: mockTraffic(this.elapsedS) });
    // What the aircraft carries: once per second, like the SimConnect transport.
    this.stepLoading(dtS);
    if (this.ticks % Math.max(1, Math.round(1_000 / this.periodMs)) === 0) {
      this.publishLoad();
      // The cockpit too, so its sample never goes stale while nothing changes.
      this.publishCockpit();
    }
  }

  private scenarioLength(): number {
    return this.scenario.reduce((total, s) => total + s.durationS, 0);
  }

  private toState(): AircraftState {
    const k = this.kinematics;
    return {
      identity: { typeId: 'FBW_A32NX', title: MOCK_TITLE },
      sampledAt: this.options.clock.now(),
      position: {
        position: { lat: k.lat, lon: k.lon },
        altitudeMsl: feet(k.altitudeFt),
        // The mock flies in ISA at standard pressure: the altimeter reads true altitude.
        indicatedAltitude: feet(k.altitudeFt),
        heading: degreesTrue(k.headingDeg),
        track: degreesTrue(k.headingDeg),
        groundSpeed: knots(k.groundSpeedKt),
        // No wind in the mock: IAS approximated from GS, decreasing with altitude (~2 %/1000 ft).
        indicatedAirspeed: knots(
          k.onGround
            ? Math.max(0, k.groundSpeedKt)
            : k.groundSpeedKt / (1 + 0.02 * (k.altitudeFt / 1000)),
        ),
        verticalSpeed: feetPerMinute(k.verticalSpeedFpm),
        onGround: k.onGround,
      },
    };
  }

  private setConnection(status: ConnectionStatus): void {
    if (status === this.connection) return;
    this.connection = status;
    this.emit({ type: 'simulator.connectionChanged', status });
  }

  private emit(event: ProviderEvent): void {
    for (const listener of [...this.listeners]) listener(event);
  }
}
