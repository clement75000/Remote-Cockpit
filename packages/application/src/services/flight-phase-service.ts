import {
  advanceFlightPhase,
  type FlightPhase,
  type FlightPhaseTracker,
} from '@remote-cockpit/domain';
import type { EventBus } from '../events/event-bus';
import type { IAircraftStateService, Unsubscribe } from '../ports';

export interface FlightPhaseServiceOptions {
  readonly eventBus: EventBus;
  /** The latest cockpit read-back (flaps, parking brake, pushback, engines) refines the phase when available. */
  readonly aircraftState: Pick<IAircraftStateService, 'cockpit'>;
}

/**
 * Procedural flight phase (docs §6.3, Phase 8), derived from every aircraft sample by the domain
 * tracker. Publishes `aircraft.phaseChanged` on each change. A new flight, a new aircraft or a
 * lost simulator link make the phase unknown; the next sample infers it afresh.
 */
export class FlightPhaseService {
  private tracker: FlightPhaseTracker | null = null;
  private readonly unsubscribes: readonly Unsubscribe[];

  constructor(private readonly options: FlightPhaseServiceOptions) {
    const bus = options.eventBus;
    this.unsubscribes = [
      bus.subscribe('aircraft.stateSampled', (event) => {
        const cockpit = options.aircraftState.cockpit();
        const previous = this.tracker?.phase ?? null;
        this.tracker = advanceFlightPhase(this.tracker, {
          sampledAt: event.state.sampledAt,
          position: event.state.position,
          flaps: cockpit?.flightControls.flaps ?? null,
          parkingBrake: cockpit?.ground.parkingBrake ?? null,
          pushback: cockpit?.ground.pushback ?? null,
          engineRunning: cockpit
            ? cockpit.engines.engine1.state === 'running' ||
              cockpit.engines.engine2.state === 'running'
            : null,
        });
        if (this.tracker.phase !== previous) {
          bus.publish({ type: 'aircraft.phaseChanged', phase: this.tracker.phase });
        }
      }),
      bus.subscribe('simulator.flightLoaded', () => {
        this.forget();
      }),
      bus.subscribe('aircraft.detected', () => {
        this.forget();
      }),
      bus.subscribe('simulator.connectionChanged', (event) => {
        if (event.status === 'disconnected') this.forget();
      }),
    ];
  }

  /** The current phase, or `null` before the first sample. */
  current(): FlightPhase | null {
    return this.tracker?.phase ?? null;
  }

  dispose(): void {
    for (const unsubscribe of this.unsubscribes) unsubscribe();
  }

  private forget(): void {
    if (!this.tracker) return;
    this.tracker = null;
    this.options.eventBus.publish({ type: 'aircraft.phaseChanged', phase: null });
  }
}
