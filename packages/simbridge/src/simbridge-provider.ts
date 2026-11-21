import { type Result } from '@remote-cockpit/shared';
import type {
  Cancel,
  ISimulatorProvider,
  ProviderError,
  ProviderEvent,
  ProviderStatus,
  Scheduler,
  Unsubscribe,
} from '@remote-cockpit/application';
import type { AircraftCommand, ConnectionStatus } from '@remote-cockpit/domain';
import type { StateTransport } from '@remote-cockpit/simconnect';
import type { SimBridgeClient } from './simbridge-client';

export interface SimBridgeProviderOptions {
  /** Live aircraft state and commands: SimConnect. */
  readonly stateTransport: StateTransport;
  readonly simBridge: Pick<SimBridgeClient, 'isAvailable'>;
  readonly scheduler: Scheduler;
  /** How often SimBridge availability is re-checked (default 5 s). */
  readonly healthPollMs?: number;
}

/**
 * The production provider: SimBridge + SimConnect composed behind `ISimulatorProvider`
 * (ADR-0003). Aggregate status:
 *
 * - SimConnect down → disconnected / connecting (nothing live is possible without it);
 * - SimConnect up, SimBridge down → degraded (MCDU / OFP features unavailable);
 * - both up → connected.
 */
export class SimBridgeProvider implements ISimulatorProvider {
  readonly id = 'simbridge' as const;
  private simBridgeStatus: ConnectionStatus = 'disconnected';
  private aggregate: ConnectionStatus = 'disconnected';
  private cancelPolling: Cancel | null = null;
  private readonly listeners = new Set<(event: ProviderEvent) => void>();

  constructor(private readonly options: SimBridgeProviderOptions) {
    options.stateTransport.onEvent((event) => {
      if (event.type === 'simulator.connectionChanged') {
        if (event.status === 'disconnected') this.stopPolling();
        this.refreshAggregate();
      } else {
        this.emit(event);
      }
    });
  }

  async connect(signal?: AbortSignal): Promise<Result<void, ProviderError>> {
    // Check SimBridge first so the first aggregate status shown to the pilot is already right
    // (no transient "degraded" while the first health check is in flight).
    await this.checkSimBridge();
    const result = await this.options.stateTransport.start(signal);
    if (!result.ok) return result;
    if (this.options.stateTransport.status() === 'connected' && !this.cancelPolling) {
      this.cancelPolling = this.options.scheduler.setInterval(() => {
        void this.checkSimBridge();
      }, this.options.healthPollMs ?? 5_000);
    }
    return result;
  }

  async disconnect(): Promise<void> {
    this.stopPolling();
    await this.options.stateTransport.stop();
    this.refreshAggregate();
  }

  status(): ProviderStatus {
    return {
      connection: this.aggregate,
      transports: {
        simconnect: this.options.stateTransport.status(),
        simbridge: this.simBridgeStatus,
      },
      simulatorVersion: this.options.stateTransport.simulatorVersion(),
    };
  }

  /** Commands go through SimConnect (ADR-0003): SimBridge has no variable or event API. */
  execute(command: AircraftCommand): Promise<Result<void, ProviderError>> {
    return this.options.stateTransport.execute(command);
  }

  onEvent(listener: (event: ProviderEvent) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async checkSimBridge(): Promise<void> {
    const available = await this.options.simBridge.isAvailable();
    this.simBridgeStatus = available ? 'connected' : 'disconnected';
    this.refreshAggregate();
  }

  private stopPolling(): void {
    this.cancelPolling?.();
    this.cancelPolling = null;
    this.simBridgeStatus = 'disconnected';
  }

  private refreshAggregate(): void {
    const simConnect = this.options.stateTransport.status();
    const next: ConnectionStatus =
      simConnect !== 'connected'
        ? simConnect
        : this.simBridgeStatus === 'connected'
          ? 'connected'
          : 'degraded';
    if (next === this.aggregate) return;
    this.aggregate = next;
    this.emit({ type: 'simulator.connectionChanged', status: next });
  }

  private emit(event: ProviderEvent): void {
    for (const listener of [...this.listeners]) listener(event);
  }
}
