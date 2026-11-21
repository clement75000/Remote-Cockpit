import type {
  AircraftLoad,
  AircraftState,
  CockpitState,
  DetectedAircraft,
} from '@remote-cockpit/domain';
import type { EventBus } from '../events/event-bus';
import type { IAircraftStateService, Unsubscribe } from '../ports';

/**
 * Keeps the latest aircraft state and capabilities, fed by domain events. Everything is cleared
 * on disconnect so that no consumer can present data that is no longer live as current.
 */
export class AircraftStateService implements IAircraftStateService {
  private state: AircraftState | null = null;
  private detected: DetectedAircraft | null = null;
  private cockpitState: CockpitState | null = null;
  private loadState: AircraftLoad | null = null;
  private readonly subscriptions: readonly Unsubscribe[];

  constructor(bus: EventBus) {
    this.subscriptions = [
      bus.subscribe('aircraft.detected', (event) => {
        this.detected = event.aircraft;
        this.state = null;
        this.cockpitState = null;
        this.loadState = null;
      }),
      bus.subscribe('aircraft.loadSampled', (event) => {
        this.loadState = event.load;
      }),
      bus.subscribe('aircraft.cockpitSampled', (event) => {
        this.cockpitState = event.state;
      }),
      bus.subscribe('aircraft.stateSampled', (event) => {
        this.state = event.state;
      }),
      bus.subscribe('simulator.connectionChanged', (event) => {
        if (event.status === 'disconnected') {
          this.state = null;
          this.detected = null;
          this.cockpitState = null;
          this.loadState = null;
        }
      }),
    ];
  }

  current(): AircraftState | null {
    return this.state;
  }

  detectedAircraft(): DetectedAircraft | null {
    return this.detected;
  }

  cockpit(): CockpitState | null {
    return this.cockpitState;
  }

  load(): AircraftLoad | null {
    return this.loadState;
  }

  dispose(): void {
    for (const unsubscribe of this.subscriptions) unsubscribe();
  }
}
