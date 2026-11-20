import type { AircraftState, DetectedAircraft } from './aircraft';
import type { FlightPlan, FlightPlanProgress } from './flight-plan';
import type { ConnectionStatus } from './simulator';

/**
 * Domain events published on the application EventBus. The union grows phase by phase
 * (full catalogue: docs/architecture/04-domain-model.md §6.11).
 */
export type DomainEvent =
  | { readonly type: 'simulator.connectionChanged'; readonly status: ConnectionStatus }
  | { readonly type: 'aircraft.detected'; readonly aircraft: DetectedAircraft }
  | { readonly type: 'aircraft.stateSampled'; readonly state: AircraftState }
  /** A plan was imported or cleared (`null`). */
  | { readonly type: 'flightPlan.changed'; readonly plan: FlightPlan | null }
  /** Sequencing result for the latest aircraft sample; `null` when it cannot be computed. */
  | {
      readonly type: 'flightPlan.progressed';
      readonly planId: string;
      readonly progress: FlightPlanProgress | null;
    };

export type DomainEventType = DomainEvent['type'];

export type DomainEventOf<T extends DomainEventType> = Extract<DomainEvent, { readonly type: T }>;
