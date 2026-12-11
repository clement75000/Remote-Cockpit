import type {
  AircraftCapabilities,
  AircraftCommand,
  AircraftLoad,
  AircraftTypeId,
  CameraState,
  CameraTravelPlanId,
  CockpitState,
  Timestamp,
  Vec3,
} from '@remote-cockpit/domain';
import type { SimVarDefinition, SimVarValue } from '../session';

/**
 * One simulator write (docs/architecture/13-simulator-integration.md §17.3). Names come only from
 * profile constants, never from client input (docs §14). H-events go through the MobiFlight WASM
 * module (ADR-0014): SimConnect cannot send them.
 */
export type SimAction =
  /** A K-event or a custom aircraft event (`A32NX.FCU_AP_1_PUSH`), with its parameter. */
  | { readonly kind: 'sendEvent'; readonly name: string; readonly value: number }
  /** A K-event with several parameters (`SimConnect_TransmitClientEvent_EX1`), in order. */
  | { readonly kind: 'sendEventEx'; readonly name: string; readonly values: readonly number[] }
  /** A settable simulator variable (`CAMERA STATE`), in its unit. */
  | {
      readonly kind: 'setSimVar';
      readonly name: string;
      readonly unit: string;
      readonly value: number;
    }
  /**
   * Several settable simulator variables written in one data definition, so the simulator takes
   * them together: `CAMERA VIEW TYPE AND INDEX:0/:1`, where the type alone with the old index can
   * name a view that does not exist.
   */
  | {
      readonly kind: 'setSimVars';
      readonly variables: readonly {
        readonly name: string;
        readonly unit: string;
        readonly value: number;
      }[];
    }
  /** An `L:` variable (unit `number`). */
  | { readonly kind: 'setLVar'; readonly name: string; readonly value: number }
  /**
   * A momentary control held through an `L:` variable: `pressed` (default 1), then `released`
   * (default 0) after `holdMs`.
   */
  | {
      readonly kind: 'pressLVar';
      readonly name: string;
      readonly holdMs: number;
      readonly pressed?: number;
      readonly released?: number;
    }
  /**
   * A momentary cockpit pushbutton driven by H-events (`A32NX_ECP_CLR_1_PRESSED`): `pressed`,
   * then `released` after `holdMs`. Needs the MobiFlight WASM module.
   */
  | {
      readonly kind: 'pressHEvent';
      readonly pressed: string;
      readonly released: string;
      readonly holdMs: number;
    }
  /**
   * A control that moves only while its event keeps coming (trim switches and wheels): the event
   * is sent every `everyMs` until the cockpit state satisfies `done`, or for `timeoutMs` at most.
   * A newer drive with the same `key` replaces the running one.
   */
  | {
      readonly kind: 'driveEvent';
      readonly key: string;
      readonly name: string;
      readonly value: number;
      readonly everyMs: number;
      readonly timeoutMs: number;
      readonly done: (state: CockpitState) => boolean;
    }
  /**
   * Plays a camera travelling plan with the 6DOF camera, one placement per simulator frame
   * (ADR-0024). `eyepoint` is the pilot's eye in the aircraft frame (6DOF positions are relative
   * to it); `restore` is the view to give back at the end. A newer travel replaces the running one.
   */
  | {
      readonly kind: 'cameraTravel';
      readonly plan: CameraTravelPlanId;
      readonly eyepoint: Vec3;
      readonly restore: CameraState | null;
      /** Seconds each shot lasts, for a plan of held shots. */
      readonly holdSec?: number;
    }
  /** Ends the running travel and gives the view back. */
  | { readonly kind: 'cameraTravelStop' };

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
   * `raw` is the latest sample as read, for profile data that is not flight deck state (e.g. the
   * throttle calibration).
   */
  readonly translate: (
    command: AircraftCommand,
    current: CockpitState,
    raw: readonly SimVarValue[],
  ) => readonly SimAction[];
}

/** How a profile reads what the aircraft carries (Phase 10): once per second, on change. */
export interface LoadMapping {
  readonly variables: readonly SimVarDefinition[];
  /** Anti-corruption layer: raw values → domain `AircraftLoad`; `null` for malformed samples. */
  readonly toAircraftLoad: (
    values: readonly SimVarValue[],
    sampledAt: Timestamp,
  ) => AircraftLoad | null;
}

/**
 * The aircraft the simulator has loaded. A livery sets its own `title` (e.g. "Airbus A320 Neo Air
 * France"), so the `path` of its `aircraft.cfg` (`SimObjects\Airplanes\FlyByWire_A320_NEO\...`)
 * is what identifies the aircraft whatever the livery. Empty when not known.
 */
export interface LoadedAircraft {
  readonly title: string;
  readonly path: string;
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
  /** Matches the loaded aircraft: its `TITLE` simvar or its `aircraft.cfg` path. */
  readonly matches: (aircraft: LoadedAircraft) => boolean;
  readonly capabilities: AircraftCapabilities;
  /** Flight deck read-back and commands; `null` = position only (no Flight Deck controls). */
  readonly cockpit: CockpitMapping | null;
  /** Passengers, holds, fuel, weights and CG; `null` = not read. */
  readonly load: LoadMapping | null;
}
