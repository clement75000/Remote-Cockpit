import type { Unsubscribe } from '@remote-cockpit/application';

/**
 * Minimal SimConnect surface the platform needs. `NodeSimConnectConnector` implements it on top
 * of `node-simconnect`; tests use a fake. Keeping our own interface means the transport logic is
 * fully unit-testable and the third-party library stays at the very edge.
 */
/** `xyz`: a SimConnect XYZ structure (three float64, x y z), such as `EYEPOINT POSITION`. */
export type SimVarType = 'float64' | 'int32' | 'string256' | 'xyz';

export interface SimVarDefinition {
  readonly name: string;
  /** SimConnect unit name, or `null` for strings. */
  readonly unit: string | null;
  readonly type: SimVarType;
  /**
   * With an on-change rate, a change smaller than this (in `unit`) does not count as a change
   * (SimConnect `fEpsilon`, compared with the last value sent). For analog values that move every
   * frame (N1, fuel burn), so a block of switches is not re-sent at the frame rate. Default 0.
   */
  readonly epsilon?: number;
}

export type SimVarXyz = readonly [x: number, y: number, z: number];
export type SimVarValue = number | string | SimVarXyz;

export type SampleRate =
  /** Every N simulation frames (≈ 30-60 frames per second). */
  | { readonly kind: 'frames'; readonly every: number }
  /** Checked once per second, delivered only when a value changed. */
  | { readonly kind: 'secondOnChange' }
  /** Checked every N simulation frames, delivered only when a value changed (read-back). */
  | { readonly kind: 'framesOnChange'; readonly every: number };

/** One aircraft returned by a nearby-aircraft request. */
export interface NearbyObject {
  readonly objectId: number;
  readonly values: readonly SimVarValue[];
}

export interface SimConnectSession {
  /** Reported by the simulator on open, used for MSFS 2020 / 2024 detection. */
  readonly applicationName: string;
  /** Values arrive in the order of `variables`. */
  subscribe(
    variables: readonly SimVarDefinition[],
    rate: SampleRate,
    onData: (values: readonly SimVarValue[]) => void,
  ): Unsubscribe;
  /**
   * One request for `variables` on every aircraft within `radiusMeters` (the user aircraft
   * included; SimConnect caps the radius at 200 km). Resolves when all answers arrived.
   */
  requestNearbyAircraft(
    variables: readonly SimVarDefinition[],
    radiusMeters: number,
  ): Promise<readonly NearbyObject[]>;
  /**
   * The simulator loaded a flight (SimConnect system event `FlightLoaded`): a new flight, a
   * restart or a saved flight. `flight` is the flight file name, possibly empty.
   */
  onFlightLoaded(listener: (flight: string) => void): Unsubscribe;
  /**
   * Path of the user aircraft's `aircraft.cfg` (SimConnect system state `AircraftLoaded`), e.g.
   * `SimObjects\Airplanes\FlyByWire_A320_NEO\aircraft.cfg`. Resolves `''` when unknown.
   */
  aircraftPath(): Promise<string>;
  /**
   * The simulator finished loading an aircraft (SimConnect system event `AircraftLoaded`): a new
   * aircraft or livery. `path` is its `aircraft.cfg`, as `aircraftPath` answers it.
   */
  onAircraftLoaded(listener: (path: string) => void): Unsubscribe;
  /**
   * Sends a simulator event to the user aircraft: a K-event (`PARKING_BRAKES`) or a custom
   * aircraft event (`A32NX.FCU_AP_1_PUSH`). Negative values are sent as their 32-bit pattern.
   */
  transmitEvent(name: string, value: number): void;
  /** Sends a simulator event with up to five parameters (`TransmitClientEvent_EX1`). */
  transmitEventEx(name: string, values: readonly number[]): void;
  /** Writes one variable on the user aircraft: a SimVar or an `L:` variable. */
  setVariable(variable: SimVarDefinition, value: number): void;
  /** Writes several SimVars in one data definition, so the simulator applies them at once. */
  setVariables(
    writes: readonly { readonly variable: SimVarDefinition; readonly value: number }[],
  ): void;
  /**
   * Runs RPN calculator code in the simulator (`(>H:A32NX_ECP_CLR_1_PRESSED)`) through the
   * MobiFlight WASM module's command channel. Without the module installed nothing happens.
   */
  executeCalculatorCode(code: string): void;
  /**
   * Places the camera relative to the pilot's eyepoint (`SimConnect_CameraSetRelative6DOF`,
   * camera state 7): metres x right, y up, z forward; degrees, pitch positive looking up, heading
   * within -180…180 (MSFS refuses a frame outside it).
   */
  setCamera6dof(
    x: number,
    y: number,
    z: number,
    pitch: number,
    bank: number,
    heading: number,
  ): void;
  /** Fires once when the simulator quits or the connection drops. */
  onClose(listener: () => void): Unsubscribe;
  close(): void;
}

export interface SimConnectConnector {
  /** Rejects when no simulator is reachable. */
  open(appName: string): Promise<SimConnectSession>;
}
