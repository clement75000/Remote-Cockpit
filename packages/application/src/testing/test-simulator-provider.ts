import { err, ok, type Result } from '@remote-cockpit/shared';
import type { AircraftCommand, ConnectionStatus } from '@remote-cockpit/domain';
import type {
  ISimulatorProvider,
  ProviderError,
  ProviderEvent,
  ProviderStatus,
  Unsubscribe,
} from '../ports';

/**
 * Fully manual provider for unit/integration tests: no timers, no I/O. Tests drive it with
 * `emit()` and `failNextConnect()` (docs/architecture/13-simulator-integration.md §17.6).
 */
export class TestSimulatorProvider implements ISimulatorProvider {
  readonly id = 'test' as const;
  private connection: ConnectionStatus = 'disconnected';
  private readonly listeners = new Set<(event: ProviderEvent) => void>();
  private nextConnectError: ProviderError | null = null;
  private nextExecuteError: ProviderError | null = null;
  /** Every command the provider accepted, in order. */
  readonly executed: AircraftCommand[] = [];

  connect(signal?: AbortSignal): Promise<Result<void, ProviderError>> {
    if (signal?.aborted) return Promise.resolve(err({ kind: 'aborted' }));
    this.setConnection('connecting');
    const failure = this.nextConnectError;
    this.nextConnectError = null;
    if (failure) {
      this.setConnection('disconnected');
      return Promise.resolve(err(failure));
    }
    this.setConnection('connected');
    return Promise.resolve(ok(undefined));
  }

  disconnect(): Promise<void> {
    this.setConnection('disconnected');
    return Promise.resolve();
  }

  status(): ProviderStatus {
    return {
      connection: this.connection,
      transports: {},
      simulatorVersion: this.connection === 'disconnected' ? null : 'unknown',
    };
  }

  onEvent(listener: (event: ProviderEvent) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Records the command; tests answer with `emit({ type: 'aircraft.cockpitSampled', … })`. */
  execute(command: AircraftCommand): Promise<Result<void, ProviderError>> {
    if (this.connection === 'disconnected')
      return Promise.resolve(
        err({ kind: 'unreachable', transport: 'simulator', detail: 'not connected' }),
      );
    const failure = this.nextExecuteError;
    this.nextExecuteError = null;
    if (failure) return Promise.resolve(err(failure));
    this.executed.push(command);
    return Promise.resolve(ok(undefined));
  }

  /** Test hook: make the next `execute()` fail with the given error. */
  failNextExecute(error: ProviderError): void {
    this.nextExecuteError = error;
  }

  /** Test hook: make the next `connect()` fail with the given error. */
  failNextConnect(error: ProviderError): void {
    this.nextConnectError = error;
  }

  /** Test hook: emit an arbitrary provider event to all listeners. */
  emit(event: ProviderEvent): void {
    for (const listener of [...this.listeners]) listener(event);
  }

  private setConnection(status: ConnectionStatus): void {
    if (status === this.connection) return;
    this.connection = status;
    this.emit({ type: 'simulator.connectionChanged', status });
  }
}
