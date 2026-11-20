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
  degreesTrue,
  feet,
  feetPerMinute,
  knots,
  type AircraftCapabilities,
  type AircraftState,
  type ConnectionStatus,
} from '@remote-cockpit/domain';
import { initialKinematicState, step, type KinematicState } from './kinematics';
import { mockTraffic } from './mock-traffic';
import { MOCK_SCENARIO, segmentAt, type ScenarioSegment } from './scenario';

export interface MockSimulatorOptions {
  readonly scheduler: Scheduler;
  readonly clock: Clock;
  /** Samples per second (default 10). */
  readonly sampleRateHz?: number;
  readonly scenario?: readonly ScenarioSegment[];
}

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
    'mcdu',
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
  private readonly scenario: readonly ScenarioSegment[];

  constructor(private readonly options: MockSimulatorOptions) {
    this.periodMs = 1000 / (options.sampleRateHz ?? 10);
    this.scenario = options.scenario ?? MOCK_SCENARIO;
    this.kinematics = initialKinematicState(this.scenario);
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
    return Promise.resolve(ok(undefined));
  }

  disconnect(): Promise<void> {
    this.cancelSampling?.();
    this.cancelSampling = null;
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
    const dtS = this.periodMs / 1000;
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
