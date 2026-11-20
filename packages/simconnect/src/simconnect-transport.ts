import { err, ok, type Result } from '@remote-cockpit/shared';
import type { Clock, ProviderError, ProviderEvent, Unsubscribe } from '@remote-cockpit/application';
import type { ConnectionStatus, SimulatorVersion } from '@remote-cockpit/domain';
import { resolveProfile } from './profiles/profiles';
import type { AircraftProfile } from './profiles/aircraft-profile';
import { POSITION_SIMVARS, TITLE_SIMVAR, toPositionState } from './position-simvars';
import type { SimConnectConnector, SimConnectSession } from './session';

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
}

export interface SimConnectTransportOptions {
  readonly connector: SimConnectConnector;
  readonly clock: Clock;
  /** Name shown in the simulator's SimConnect inspector. */
  readonly appName?: string;
  /** Sample every N simulation frames (default 4, ≈ 8-15 Hz). */
  readonly sampleEveryFrames?: number;
}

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
  private readonly cleanups: Unsubscribe[] = [];
  private readonly listeners = new Set<(event: ProviderEvent) => void>();

  constructor(private readonly options: SimConnectTransportOptions) {}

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
    return ok(undefined);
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

  private onTitle(title: string): void {
    if (title === this.title && this.profile) return;
    this.title = title;
    this.profile = resolveProfile(title);
    this.emit({
      type: 'aircraft.detected',
      aircraft: {
        identity: { typeId: this.profile.typeId, title },
        capabilities: this.profile.capabilities,
      },
    });
  }

  private onPosition(values: Parameters<typeof toPositionState>[0]): void {
    if (!this.profile) return; // wait for detection so samples always carry an identity
    const position = toPositionState(values);
    if (!position) return;
    this.emit({
      type: 'aircraft.stateSampled',
      state: {
        identity: { typeId: this.profile.typeId, title: this.title },
        sampledAt: this.options.clock.now(),
        position,
      },
    });
  }

  private teardown(): void {
    if (!this.session) return;
    for (const cleanup of this.cleanups.splice(0)) cleanup();
    this.session = null;
    this.profile = null;
    this.title = '';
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
