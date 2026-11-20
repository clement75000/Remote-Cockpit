import type { ConnectionStatus, Timestamp } from '@remote-cockpit/domain';
import type { Clock, ISimulatorProvider, ProviderId } from '../ports';

export interface SystemHealth {
  readonly status: 'ok' | 'degraded';
  readonly version: string;
  readonly uptimeSeconds: number;
  readonly simulator: {
    readonly provider: ProviderId | 'none';
    readonly connection: ConnectionStatus;
  };
}

export interface GetSystemHealthDeps {
  readonly clock: Clock;
  readonly startedAt: Timestamp;
  readonly version: string;
  /** `null` when no simulator provider is configured (Phase 0 default). */
  readonly provider: ISimulatorProvider | null;
}

/**
 * Health is "degraded" whenever a configured provider is not fully connected. Having no provider
 * configured is a valid setup (e.g. EFB-only use), so it reports "ok".
 */
export function createGetSystemHealth(deps: GetSystemHealthDeps): () => SystemHealth {
  return () => {
    const connection = deps.provider?.status().connection ?? 'disconnected';
    const degraded = deps.provider !== null && connection !== 'connected';
    return {
      status: degraded ? 'degraded' : 'ok',
      version: deps.version,
      uptimeSeconds: Math.max(0, Math.floor((deps.clock.now() - deps.startedAt) / 1000)),
      simulator: { provider: deps.provider?.id ?? 'none', connection },
    };
  };
}
