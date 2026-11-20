import type { AircraftCapabilities, AircraftState } from './aircraft';
import type { ConnectionStatus } from './simulator';

/**
 * Domain events published on the application EventBus. The union grows phase by phase
 * (full catalogue: docs/architecture/04-domain-model.md §6.11).
 */
export type DomainEvent =
  | { readonly type: 'simulator.connectionChanged'; readonly status: ConnectionStatus }
  | { readonly type: 'aircraft.detected'; readonly capabilities: AircraftCapabilities }
  | { readonly type: 'aircraft.stateSampled'; readonly state: AircraftState };

export type DomainEventType = DomainEvent['type'];

export type DomainEventOf<T extends DomainEventType> = Extract<DomainEvent, { readonly type: T }>;
