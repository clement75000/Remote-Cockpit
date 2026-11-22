import type { AircraftLoad, AircraftState, DetectedAircraft, FlightPhase } from './aircraft';
import type { FlightPlan, FlightPlanProgress } from './flight-plan';
import type { TrafficTarget } from './traffic';
import type { VerticalProfile, VnavStatus } from './vnav';
import type { ConnectionStatus } from './simulator';
import type { CockpitState, CommandExecution } from './cockpit';
import type { Timestamp } from './units';

/**
 * Domain events published on the application EventBus. The union grows phase by phase
 * (full catalogue: docs/architecture/04-domain-model.md §6.11).
 */
export type DomainEvent =
  | { readonly type: 'simulator.connectionChanged'; readonly status: ConnectionStatus }
  /**
   * The simulator loaded a flight: a new flight, a restart or a saved flight. Everything about
   * the previous flight (plan, sequencing) no longer applies. `flight` is the flight file, if
   * the simulator gives it.
   */
  | { readonly type: 'simulator.flightLoaded'; readonly flight: string | null }
  | { readonly type: 'aircraft.detected'; readonly aircraft: DetectedAircraft }
  | { readonly type: 'aircraft.stateSampled'; readonly state: AircraftState }
  /** The latest picture of the aircraft around the user (replaces the previous one). */
  | { readonly type: 'traffic.updated'; readonly targets: readonly TrafficTarget[] }
  /** A plan was imported or cleared (`null`). */
  | { readonly type: 'flightPlan.changed'; readonly plan: FlightPlan | null }
  /** Sequencing result for the latest aircraft sample; `null` when it cannot be computed. */
  | {
      readonly type: 'flightPlan.progressed';
      readonly planId: string;
      readonly progress: FlightPlanProgress | null;
    }
  /** The computed vertical profile of the active plan changed (`null`: none). */
  | { readonly type: 'vnav.profileChanged'; readonly profile: VerticalProfile | null }
  /** Deviation and descent advice for the latest sample (`null`: no profile or aircraft). */
  | { readonly type: 'vnav.statusUpdated'; readonly status: VnavStatus | null }
  /** What the aircraft carries: passengers, holds, fuel, weights and CG (1 Hz, on change). */
  | { readonly type: 'aircraft.loadSampled'; readonly load: AircraftLoad }
  /** Flight deck controls as read back from the aircraft (on change). */
  | { readonly type: 'aircraft.cockpitSampled'; readonly state: CockpitState }
  /** A command entered or changed its lifecycle state (ADR-0007). */
  | { readonly type: 'command.statusChanged'; readonly execution: CommandExecution }
  /** The procedural flight phase changed (`null`: unknown, no aircraft). Phase 8. */
  | { readonly type: 'aircraft.phaseChanged'; readonly phase: FlightPhase | null }
  /**
   * Checklist progress of the current flight changed: an item, a reset, or a new session. The
   * session itself is read from the checklist service (its types live in `packages/checklist`).
   */
  | { readonly type: 'checklist.sessionChanged'; readonly flightId: string }
  /** Camera views saved on cards changed for an aircraft's set (`FBW_A32NX@msfs2024`). */
  | { readonly type: 'camera.shortcutsChanged'; readonly aircraft: string }
  /**
   * The online network picture or its availability changed (Phase 9). The data is read from the
   * network service; `updatedAt` is the time of the latest picture, `null` when there is none.
   */
  | { readonly type: 'network.snapshotUpdated'; readonly updatedAt: Timestamp | null };

export type DomainEventType = DomainEvent['type'];

export type DomainEventOf<T extends DomainEventType> = Extract<DomainEvent, { readonly type: T }>;
