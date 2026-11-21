import type { Result } from '@remote-cockpit/shared';
import type {
  AircraftCommand,
  ConnectionStatus,
  DomainEvent,
  SimulatorTransport,
  SimulatorVersion,
} from '@remote-cockpit/domain';

export type ProviderId = 'mock' | 'test' | 'simbridge';

export interface ProviderStatus {
  /** Aggregate status shown to the pilot. */
  readonly connection: ConnectionStatus;
  /** Per-transport health; only populated by providers that have transports (ADR-0003). */
  readonly transports: Readonly<Partial<Record<SimulatorTransport, ConnectionStatus>>>;
  /** Detected simulator product, or `null` while not connected. */
  readonly simulatorVersion: SimulatorVersion | null;
}

export type ProviderError =
  | { readonly kind: 'aborted' }
  | {
      readonly kind: 'unreachable';
      readonly transport: SimulatorTransport | 'simulator';
      readonly detail: string;
    }
  | { readonly kind: 'protocol'; readonly detail: string }
  /** The aircraft (profile) has no mapping for this command. */
  | { readonly kind: 'unsupported'; readonly detail: string };

/** Events a provider may emit. Kept as a subset of domain events so the bus can relay them as-is. */
export type ProviderEvent = Extract<
  DomainEvent,
  {
    readonly type:
      | 'simulator.connectionChanged'
      | 'simulator.flightLoaded'
      | 'aircraft.detected'
      | 'aircraft.stateSampled'
      | 'aircraft.cockpitSampled'
      | 'aircraft.loadSampled'
      | 'traffic.updated';
  }
>;

export type Unsubscribe = () => void;

/**
 * The single seam between the platform and any simulator technology
 * (docs/architecture/13-simulator-integration.md §17.2).
 *
 * Every implementation must pass `describeSimulatorProviderContract` from
 * `@remote-cockpit/application/testing`.
 */
export interface ISimulatorProvider {
  readonly id: ProviderId;
  connect(signal?: AbortSignal): Promise<Result<void, ProviderError>>;
  disconnect(): Promise<void>;
  status(): ProviderStatus;
  onEvent(listener: (event: ProviderEvent) => void): Unsubscribe;
  /**
   * Sends a command to the aircraft (fire and forget, ADR-0007). `ok` means the simulator took
   * it; whether the aircraft obeyed shows in the next `aircraft.cockpitSampled` events, which the
   * command service checks against the command's expected read-back.
   */
  execute(command: AircraftCommand): Promise<Result<void, ProviderError>>;
}
