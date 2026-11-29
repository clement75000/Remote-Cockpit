import { assertNever, err, ok, type Result } from '@remote-cockpit/shared';
import type {
  Cancel,
  Clock,
  ProviderError,
  ProviderEvent,
  Scheduler,
  Unsubscribe,
} from '@remote-cockpit/application';
import type {
  AircraftCommand,
  CockpitState,
  ConnectionStatus,
  GeoPoint,
  SimulatorVersion,
  Timestamp,
} from '@remote-cockpit/domain';
import { resolveProfile } from './profiles/profiles';
import type { AircraftProfile, SimAction } from './profiles/aircraft-profile';
import { POSITION_SIMVARS, TITLE_SIMVAR, toPositionState } from './position-simvars';
import type {
  SimConnectConnector,
  SimConnectSession,
  SimVarDefinition,
  SimVarValue,
} from './session';
import { TRAFFIC_SIMVARS, trafficAround } from './traffic-simvars';

/**
 * The live-state transport behind the composite provider (ADR-0003). `SimConnectTransport` is the
 * production implementation; the composite depends only on this interface.
 */
export interface StateTransport {
  start(signal?: AbortSignal): Promise<Result<void, ProviderError>>;
  stop(): Promise<void>;
  status(): ConnectionStatus;
  simulatorVersion(): SimulatorVersion | null;
  onEvent(listener: (event: ProviderEvent) => void): Unsubscribe;
  /** Translates the command with the aircraft profile and sends it (ADR-0007). */
  execute(command: AircraftCommand): Promise<Result<void, ProviderError>>;
}

export interface SimConnectTransportOptions {
  readonly connector: SimConnectConnector;
  readonly clock: Clock;
  /** Name shown in the simulator's SimConnect inspector. */
  readonly appName?: string;
  /** Releases momentary pushbuttons (`pressLVar`); real timers without it. */
  readonly scheduler?: Scheduler;
  /**
   * A cockpit sample the profile could not read (unexpected value) is dropped, which freezes the
   * app on the last good state. This reports which variables changed since that state, once per
   * distinct set, so the culprit shows in the log.
   */
  readonly onRejectedSample?: (changed: readonly { name: string; value: SimVarValue }[]) => void;
  /** Sample every N simulation frames (default 4, ≈ 8-15 Hz). */
  readonly sampleEveryFrames?: number;
  /** Traffic (other aircraft) polling; off without it. */
  readonly traffic?: {
    readonly scheduler: Scheduler;
    /** Default 40 NM. */
    readonly radiusNm?: number;
    /** Default 2 s. */
    readonly intervalMs?: number;
  };
}

/** The flight deck block is checked every N frames (on change). */
const COCKPIT_EVERY_FRAMES = 2;

/** Re-publish an unchanged flight deck state this often, well inside `STALE_AFTER_MS` (2 s). */
const COCKPIT_REFRESH_MS = 500;

const lvar = (name: string): SimVarDefinition => ({
  name: `L:${name}`,
  unit: 'number',
  type: 'float64',
});

/** Real timers, for momentary pushbuttons when no scheduler is injected. */
const realTimers: Pick<Scheduler, 'setTimeout'> = {
  setTimeout: (callback, delayMs) => {
    const handle = setTimeout(callback, delayMs);
    return () => {
      clearTimeout(handle);
    };
  },
};

/** Maps SimConnect's `applicationName` to the simulator product. */
export function detectSimulatorVersion(applicationName: string): SimulatorVersion {
  if (/kittyhawk/i.test(applicationName)) return 'msfs2020';
  if (/sunrise/i.test(applicationName)) return 'msfs2024';
  return 'unknown';
}

/**
 * Reads the user aircraft from SimConnect: detects the aircraft from its title, resolves the
 * aircraft profile, and publishes position samples. A title change (aircraft swapped) re-detects.
 */
export class SimConnectTransport implements StateTransport {
  private session: SimConnectSession | null = null;
  private connection: ConnectionStatus = 'disconnected';
  private version: SimulatorVersion | null = null;
  private profile: AircraftProfile | null = null;
  private title = '';
  /** Bumped by each path request and `AircraftLoaded` event: older answers are dropped. */
  private pathAnswers = 0;
  private readonly cleanups: Unsubscribe[] = [];
  private readonly listeners = new Set<(event: ProviderEvent) => void>();
  private ownPosition: GeoPoint | null = null;
  private trafficTimer: Cancel | null = null;
  private cockpit: CockpitState | null = null;
  /** The sample `cockpit` was read from, for the profile's translation. */
  private cockpitRaw: readonly SimVarValue[] = [];
  /** Running `driveEvent`s, by key. */
  private readonly drives = new Map<string, Cancel>();
  private cockpitSubscription: Unsubscribe | null = null;
  private loadSubscription: Unsubscribe | null = null;

  constructor(private readonly options: SimConnectTransportOptions) {}

  private after(delayMs: number, callback: () => void): Cancel {
    return (this.options.scheduler ?? realTimers).setTimeout(callback, delayMs);
  }

  /** Repeats an event until the aircraft shows the target (or the drive times out). */
  private drive(action: Extract<SimAction, { kind: 'driveEvent' }>): void {
    this.drives.get(action.key)?.();
    let remaining = Math.ceil(action.timeoutMs / action.everyMs);
    const step = () => {
      const { session, cockpit } = this;
      if (!session || !cockpit || action.done(cockpit) || remaining <= 0) {
        this.drives.delete(action.key);
        return;
      }
      remaining -= 1;
      session.transmitEvent(action.name, action.value);
      this.drives.set(action.key, this.after(action.everyMs, step));
    };
    step();
  }

  async start(signal?: AbortSignal): Promise<Result<void, ProviderError>> {
    if (signal?.aborted) return err({ kind: 'aborted' });
    if (this.session) return ok(undefined);
    this.setConnection('connecting');
    let session: SimConnectSession;
    try {
      session = await this.options.connector.open(this.options.appName ?? 'Remote Cockpit');
    } catch (error) {
      this.setConnection('disconnected');
      return err({ kind: 'unreachable', transport: 'simconnect', detail: describe(error) });
    }
    if (signal?.aborted) {
      session.close();
      this.setConnection('disconnected');
      return err({ kind: 'aborted' });
    }
    this.session = session;
    this.version = detectSimulatorVersion(session.applicationName);
    this.cleanups.push(
      session.onClose(() => {
        this.teardown();
      }),
      session.onFlightLoaded((flight) => {
        this.emit({ type: 'simulator.flightLoaded', flight: flight.trim() === '' ? null : flight });
      }),
      session.onAircraftLoaded((path) => {
        this.onAircraftLoaded(path);
      }),
      session.subscribe(TITLE_SIMVAR, { kind: 'secondOnChange' }, ([title]) => {
        if (typeof title === 'string') this.onTitle(title);
      }),
      session.subscribe(
        POSITION_SIMVARS,
        { kind: 'frames', every: this.options.sampleEveryFrames ?? 4 },
        (values) => {
          this.onPosition(values);
        },
      ),
    );
    this.setConnection('connected');
    this.scheduleTraffic(0);
    return ok(undefined);
  }

  /** Polls the aircraft around the user and publishes the picture (`traffic.updated`). */
  private scheduleTraffic(delayMs: number): void {
    const traffic = this.options.traffic;
    if (!traffic || !this.session) return;
    const interval = traffic.intervalMs ?? 2_000;
    this.trafficTimer = traffic.scheduler.setTimeout(() => {
      this.trafficTimer = null;
      const session = this.session;
      if (!session) return;
      const radiusMeters = (traffic.radiusNm ?? 40) * 1852;
      void session.requestNearbyAircraft(TRAFFIC_SIMVARS, radiusMeters).then(
        (objects) => {
          if (this.session !== session) return;
          this.emit({ type: 'traffic.updated', targets: trafficAround(objects, this.ownPosition) });
          this.scheduleTraffic(interval);
        },
        () => {
          if (this.session === session) this.scheduleTraffic(interval);
        },
      );
    }, delayMs);
  }

  stop(): Promise<void> {
    const session = this.session;
    this.teardown();
    session?.close();
    return Promise.resolve();
  }

  status(): ConnectionStatus {
    return this.connection;
  }

  simulatorVersion(): SimulatorVersion | null {
    return this.version;
  }

  onEvent(listener: (event: ProviderEvent) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  execute(command: AircraftCommand): Promise<Result<void, ProviderError>> {
    const { session, profile, cockpit } = this;
    if (!session)
      return Promise.resolve(
        err({ kind: 'unreachable', transport: 'simconnect', detail: 'SimConnect not connected' }),
      );
    if (!profile?.cockpit)
      return Promise.resolve(
        err({ kind: 'unsupported', detail: 'This aircraft has no Flight Deck controls mapping.' }),
      );
    if (!cockpit)
      return Promise.resolve(
        err({
          kind: 'protocol',
          detail: 'No flight deck state has been read from the aircraft yet.',
        }),
      );
    for (const action of profile.cockpit.translate(command, cockpit, this.cockpitRaw)) {
      switch (action.kind) {
        case 'sendEvent':
          session.transmitEvent(action.name, action.value);
          break;
        case 'sendEventEx':
          session.transmitEventEx(action.name, action.values);
          break;
        case 'setSimVar':
          session.setVariable(
            { name: action.name, unit: action.unit, type: 'float64' },
            action.value,
          );
          break;
        case 'setSimVars':
          session.setVariables(
            action.variables.map(({ name, unit, value }) => ({
              variable: { name, unit, type: 'float64' },
              value,
            })),
          );
          break;
        case 'setLVar':
          session.setVariable(lvar(action.name), action.value);
          break;
        case 'pressLVar':
          session.setVariable(lvar(action.name), action.pressed ?? 1);
          this.after(action.holdMs, () => {
            this.session?.setVariable(lvar(action.name), action.released ?? 0);
          });
          break;
        case 'pressHEvent':
          session.executeCalculatorCode(`(>H:${action.pressed})`);
          this.after(action.holdMs, () => {
            this.session?.executeCalculatorCode(`(>H:${action.released})`);
          });
          break;
        case 'driveEvent':
          this.drive(action);
          break;
        default:
          assertNever(action);
      }
    }
    return Promise.resolve(ok(undefined));
  }

  /**
   * Reads the profile's flight deck variables on change, checked every other frame: fast enough
   * for read-back (≤ 1 frame later than every frame) at half the simulator's reading work.
   */
  private subscribeCockpit(profile: AircraftProfile): void {
    this.cockpitSubscription?.();
    this.cockpitSubscription = null;
    this.cockpit = null;
    const mapping = profile.cockpit;
    if (!mapping || !this.session) return;
    this.cockpitSubscription = this.session.subscribe(
      mapping.variables,
      { kind: 'framesOnChange', every: COCKPIT_EVERY_FRAMES },
      (values) => {
        const state = mapping.toCockpitState(values, this.options.clock.now());
        if (!state) {
          this.reportRejected(mapping.variables, values);
          return;
        }
        this.lastRejected = '';
        this.cockpit = state;
        this.cockpitRaw = values;
        this.emit({ type: 'aircraft.cockpitSampled', state });
      },
    );
  }

  private lastRejected = '';

  private reportRejected(
    variables: readonly { readonly name: string }[],
    values: readonly SimVarValue[],
  ): void {
    const changed = variables.flatMap((variable, index) => {
      const value = values[index];
      if (value === undefined) return [];
      const previous = this.cockpitRaw[index];
      const suspicious = typeof value === 'number' && !Number.isFinite(value);
      return suspicious || previous !== value ? [{ name: variable.name, value }] : [];
    });
    const key = changed.map(({ name }) => name).join('|');
    if (key === this.lastRejected) return;
    this.lastRejected = key;
    this.options.onRejectedSample?.(changed);
  }

  /** Reads what the aircraft carries once per second, on change (Phase 10). */
  private subscribeLoad(profile: AircraftProfile): void {
    this.loadSubscription?.();
    this.loadSubscription = null;
    const mapping = profile.load;
    if (!mapping || !this.session) return;
    this.loadSubscription = this.session.subscribe(
      mapping.variables,
      { kind: 'secondOnChange' },
      (values) => {
        const load = mapping.toAircraftLoad(values, this.options.clock.now());
        if (load) this.emit({ type: 'aircraft.loadSampled', load });
      },
    );
  }

  /**
   * A new title (aircraft or livery loaded): detects from the title at once, then from the
   * `aircraft.cfg` path, since a livery may use any title ("Airbus A320 Neo Air France"). The path
   * is asked for once here, and the simulator's `AircraftLoaded` event updates it whenever an
   * aircraft finishes loading, so an answer given mid-load (old or no path) is corrected.
   */
  private onTitle(title: string): void {
    if (title === this.title && this.profile) return;
    this.title = title;
    this.detect(resolveProfile(title));
    const session = this.session;
    const answer = ++this.pathAnswers;
    void session?.aircraftPath().then((path) => {
      // A newer title or `AircraftLoaded` event knows better than this answer.
      if (this.session === session && this.pathAnswers === answer) this.onPath(path);
    });
  }

  /** The simulator loaded an aircraft: its path is the latest word, pending answers are stale. */
  private onAircraftLoaded(path: string): void {
    this.pathAnswers += 1;
    this.onPath(path);
  }

  private onPath(path: string): void {
    if (!this.profile) return; // detected when the title arrives
    const profile = resolveProfile(this.title, path);
    if (profile !== this.profile) this.detect(profile);
  }

  private detect(profile: AircraftProfile): void {
    const { title } = this;
    this.profile = profile;
    this.emit({
      type: 'aircraft.detected',
      aircraft: {
        identity: { typeId: this.profile.typeId, title },
        capabilities: this.profile.capabilities,
      },
    });
    this.subscribeCockpit(this.profile);
    this.subscribeLoad(this.profile);
  }

  private onPosition(values: Parameters<typeof toPositionState>[0]): void {
    if (!this.profile) return; // wait for detection so samples always carry an identity
    const position = toPositionState(values);
    if (!position) return;
    this.ownPosition = position.position;
    const now = this.options.clock.now();
    this.emit({
      type: 'aircraft.stateSampled',
      state: {
        identity: { typeId: this.profile.typeId, title: this.title },
        sampledAt: now,
        position,
      },
    });
    this.refreshCockpit(now);
  }

  /**
   * The flight deck is read on change only, so a quiet cockpit sends nothing and would look stale.
   * A position sample proves the link is alive: re-publish the unchanged state with a fresh time.
   */
  private refreshCockpit(now: Timestamp): void {
    const cockpit = this.cockpit;
    if (!cockpit || now - cockpit.sampledAt < COCKPIT_REFRESH_MS) return;
    const state = { ...cockpit, sampledAt: now };
    this.cockpit = state;
    this.emit({ type: 'aircraft.cockpitSampled', state });
  }

  private teardown(): void {
    if (!this.session) return;
    for (const cleanup of this.cleanups.splice(0)) cleanup();
    this.cockpitSubscription?.();
    this.cockpitSubscription = null;
    this.loadSubscription?.();
    this.loadSubscription = null;
    this.cockpit = null;
    this.cockpitRaw = [];
    for (const cancel of this.drives.values()) cancel();
    this.drives.clear();
    this.trafficTimer?.();
    this.trafficTimer = null;
    this.ownPosition = null;
    this.session = null;
    this.profile = null;
    this.title = '';
    this.pathAnswers += 1;
    this.version = null;
    this.setConnection('disconnected');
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

const describe = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error);
  return message.trim() === '' ? 'Simulator not reachable (is MSFS running?)' : message;
};
