import type {
  AircraftCapabilities,
  AircraftCommand,
  AircraftTypeId,
  CockpitState,
  Timestamp,
} from '@remote-cockpit/domain';
import type { SimVarDefinition, SimVarValue } from '../session';

/**
 * One simulator write (docs/architecture/13-simulator-integration.md §17.3). Names come only from
 * profile constants, never from client input (docs §14). H-events and calculator code (MobiFlight
 * WASM) are not needed by the A32NX mapping and are left out until a profile needs them
 * (ADR-0014).
 */
export type SimAction =
  /** A K-event or a custom aircraft event (`A32NX.FCU_AP_1_PUSH`), with its parameter. */
  | { readonly kind: 'sendEvent'; readonly name: string; readonly value: number }
  /** An `L:` variable (unit `number`). */
  | { readonly kind: 'setLVar'; readonly name: string; readonly value: number };

/** How a profile reads the flight deck and translates commands (ADR-0007). */
export interface CockpitMapping {
  /** Read on change, every frame, for read-back. Values arrive in this order. */
  readonly variables: readonly SimVarDefinition[];
  /** Anti-corruption layer: raw values → domain `CockpitState`; `null` for malformed samples. */
  readonly toCockpitState: (
    values: readonly SimVarValue[],
    sampledAt: Timestamp,
  ) => CockpitState | null;
  /**
   * The actions that bring the aircraft to the commanded state. `current` makes intents
   * idempotent on toggle-only controls: a control already in the requested state needs nothing.
   */
  readonly translate: (command: AircraftCommand, current: CockpitState) => readonly SimAction[];
}

/**
 * Aircraft-specific knowledge for one aircraft type (docs/architecture/13-simulator-integration.md
 * §17.3). Profiles are pure data and pure functions: no I/O, unit-tested without a simulator.
 */
export interface AircraftProfile {
  readonly typeId: AircraftTypeId;
  /** Profile revision, bumped whenever variable mappings change (risk R2). */
  readonly version: number;
  /** Aircraft releases this profile was verified against. Informational. */
  readonly verifiedWith: string;
  /** Matches the simulator's `TITLE` simvar. */
  readonly matches: (title: string) => boolean;
  readonly capabilities: AircraftCapabilities;
  /** Flight deck read-back and commands; `null` = position only (no Flight Deck controls). */
  readonly cockpit: CockpitMapping | null;
}
