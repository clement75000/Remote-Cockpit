import type { ConnectionStatus, Timestamp } from '@remote-cockpit/domain';
import type { Clock, ISimulatorProvider, ProviderId, ProviderStatus } from '../ports';

export interface SystemHealth {
  readonly status: 'ok' | 'degraded';
  readonly version: string;
  readonly commit: string;
  readonly uptimeSeconds: number;
  readonly simulator: {
    readonly provider: ProviderId | 'none';
    readonly connection: ConnectionStatus;
    readonly transports: ProviderStatus['transports'];
    readonly simulatorVersion: ProviderStatus['simulatorVersion'];
  };
}

export interface GetSystemHealthDeps {
  readonly clock: Clock;
  readonly startedAt: Timestamp;
  readonly version: string;
  /** The build's commit (`abc1234`, `abc1234-dirty`), or `unknown`. */
  readonly commit?: string;
  /** `null` when no simulator provider is configured (Phase 0 default). */
  readonly provider: ISimulatorProvider | null;
}

const NO_PROVIDER_STATUS: ProviderStatus = {
  connection: 'disconnected',
  transports: {},
  simulatorVersion: null,
};

/**
 * Health is "degraded" whenever a configured provider is not fully connected. Having no provider
 * configured is a valid setup (e.g. EFB-only use), so it reports "ok".
 */
export function createGetSystemHealth(deps: GetSystemHealthDeps): () => SystemHealth {
  return () => {
    const status: ProviderStatus = deps.provider?.status() ?? NO_PROVIDER_STATUS;
    const connection = status.connection;
    const degraded = deps.provider !== null && connection !== 'connected';
    return {
      status: degraded ? 'degraded' : 'ok',
      version: deps.version,
      commit: deps.commit ?? 'unknown',
      uptimeSeconds: Math.max(0, Math.floor((deps.clock.now() - deps.startedAt) / 1000)),
      simulator: {
        provider: deps.provider?.id ?? 'none',
        connection,
        transports: status.transports,
        simulatorVersion: status.simulatorVersion,
      },
    };
  };
}
