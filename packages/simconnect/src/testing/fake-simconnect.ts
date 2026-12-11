import type { Unsubscribe } from '@remote-cockpit/application';
import type {
  SampleRate,
  SimConnectConnector,
  SimConnectSession,
  SimVarDefinition,
  SimVarValue,
  NearbyObject,
} from '../session';

interface Subscription {
  readonly variables: readonly SimVarDefinition[];
  readonly rate: SampleRate;
  readonly onData: (values: readonly SimVarValue[]) => void;
}

/** In-memory SimConnect session: tests push values for a set of variables. */
export class FakeSimConnectSession implements SimConnectSession {
  readonly subscriptions = new Set<Subscription>();
  private readonly closeListeners = new Set<() => void>();
  closed = false;

  constructor(readonly applicationName = 'KittyHawk') {}

  subscribe(
    variables: readonly SimVarDefinition[],
    rate: SampleRate,
    onData: (values: readonly SimVarValue[]) => void,
  ): Unsubscribe {
    const subscription = { variables, rate, onData };
    this.subscriptions.add(subscription);
    return () => {
      this.subscriptions.delete(subscription);
    };
  }

  /** What the next nearby-aircraft requests answer; the requests made are recorded. */
  nearby: readonly NearbyObject[] = [];
  readonly nearbyRequests: number[] = [];

  requestNearbyAircraft(
    _variables: readonly SimVarDefinition[],
    radiusMeters: number,
  ): Promise<readonly NearbyObject[]> {
    this.nearbyRequests.push(radiusMeters);
    return Promise.resolve(this.nearby);
  }

  private readonly flightListeners = new Set<(flight: string) => void>();

  onFlightLoaded(listener: (flight: string) => void): Unsubscribe {
    this.flightListeners.add(listener);
    return () => {
      this.flightListeners.delete(listener);
    };
  }

  /** What `aircraftPath` answers (the `aircraft.cfg` of the loaded aircraft). */
  loadedAircraftPath = '';

  aircraftPath(): Promise<string> {
    return Promise.resolve(this.loadedAircraftPath);
  }

  private readonly aircraftListeners = new Set<(path: string) => void>();

  onAircraftLoaded(listener: (path: string) => void): Unsubscribe {
    this.aircraftListeners.add(listener);
    return () => {
      this.aircraftListeners.delete(listener);
    };
  }

  /** Simulates the simulator loading an aircraft: `aircraftPath` answers it from now on. */
  loadAircraft(path: string): void {
    this.loadedAircraftPath = path;
    for (const listener of [...this.aircraftListeners]) listener(path);
  }

  /** Every event and variable write, in order. */
  readonly actions: (
    | { readonly kind: 'event'; readonly name: string; readonly value: number }
    | { readonly kind: 'eventEx'; readonly name: string; readonly values: readonly number[] }
    | { readonly kind: 'write'; readonly name: string; readonly value: number }
    | {
        readonly kind: 'writeTogether';
        readonly writes: readonly { readonly name: string; readonly value: number }[];
      }
    | { readonly kind: 'code'; readonly code: string }
  )[] = [];

  /** Every 6DOF camera placement, in order. */
  readonly camera6dof: {
    readonly position: readonly [number, number, number];
    readonly pitch: number;
    readonly heading: number;
  }[] = [];

  setCamera6dof(
    x: number,
    y: number,
    z: number,
    pitch: number,
    _bank: number,
    heading: number,
  ): void {
    this.camera6dof.push({ position: [x, y, z], pitch, heading });
  }

  executeCalculatorCode(code: string): void {
    this.actions.push({ kind: 'code', code });
  }

  transmitEvent(name: string, value: number): void {
    this.actions.push({ kind: 'event', name, value });
  }

  transmitEventEx(name: string, values: readonly number[]): void {
    this.actions.push({ kind: 'eventEx', name, values });
  }

  setVariable(variable: SimVarDefinition, value: number): void {
    this.actions.push({ kind: 'write', name: variable.name, value });
  }

  setVariables(
    writes: readonly { readonly variable: SimVarDefinition; readonly value: number }[],
  ): void {
    this.actions.push({
      kind: 'writeTogether',
      writes: writes.map(({ variable, value }) => ({ name: variable.name, value })),
    });
  }

  /** Simulates the simulator loading (or restarting) a flight. */
  loadFlight(flight: string): void {
    for (const listener of [...this.flightListeners]) listener(flight);
  }

  onClose(listener: () => void): Unsubscribe {
    this.closeListeners.add(listener);
    return () => {
      this.closeListeners.delete(listener);
    };
  }

  close(): void {
    this.closed = true;
  }

  /** Delivers values to every subscription whose first variable has this name. */
  push(firstVariable: string, values: readonly SimVarValue[]): void {
    for (const subscription of [...this.subscriptions]) {
      if (subscription.variables[0]?.name === firstVariable) subscription.onData(values);
    }
  }

  /** Simulates the simulator quitting. */
  quit(): void {
    for (const listener of [...this.closeListeners]) listener();
  }
}

export class FakeSimConnectConnector implements SimConnectConnector {
  opened = 0;
  failWith: Error | null = null;
  session = new FakeSimConnectSession();

  open(): Promise<SimConnectSession> {
    this.opened += 1;
    if (this.failWith) return Promise.reject(this.failWith);
    return Promise.resolve(this.session);
  }
}
