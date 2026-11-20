import type { Cancel, ISimulatorProvider, ProviderError, Scheduler, Unsubscribe } from '../ports';

export interface SupervisorOptions {
  readonly initialDelayMs?: number;
  readonly maxDelayMs?: number;
  /** Called after each failed attempt, e.g. for logging. */
  readonly onAttemptFailed?: (error: ProviderError, nextAttemptInMs: number) => void;
}

/**
 * Keeps a provider connected: retries failed connects and reconnects after a lost link, with
 * exponential backoff (1 s → 30 s, docs/architecture/13-simulator-integration.md §17.4).
 * The backoff resets once a connection succeeds.
 */
export class SimulatorSupervisor {
  private readonly initialDelayMs: number;
  private readonly maxDelayMs: number;
  private nextDelayMs: number;
  private pendingRetry: Cancel | null = null;
  private unsubscribe: Unsubscribe | null = null;
  private running = false;
  private attempting = false;

  constructor(
    private readonly provider: ISimulatorProvider,
    private readonly scheduler: Scheduler,
    private readonly options: SupervisorOptions = {},
  ) {
    this.initialDelayMs = options.initialDelayMs ?? 1_000;
    this.maxDelayMs = options.maxDelayMs ?? 30_000;
    this.nextDelayMs = this.initialDelayMs;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.unsubscribe = this.provider.onEvent((event) => {
      if (event.type !== 'simulator.connectionChanged') return;
      if (event.status === 'disconnected' && !this.attempting) this.scheduleRetry();
    });
    void this.attempt();
  }

  async stop(): Promise<void> {
    this.running = false;
    this.pendingRetry?.();
    this.pendingRetry = null;
    this.unsubscribe?.();
    this.unsubscribe = null;
    await this.provider.disconnect();
  }

  private async attempt(): Promise<void> {
    if (!this.running) return;
    this.attempting = true;
    const result = await this.provider.connect();
    this.attempting = false;
    // stop() may have been called while connect() was pending.
    if (this.isStopped()) return;
    if (result.ok) {
      this.nextDelayMs = this.initialDelayMs;
      return;
    }
    this.options.onAttemptFailed?.(result.error, this.nextDelayMs);
    this.scheduleRetry();
  }

  private isStopped(): boolean {
    return !this.running;
  }

  private scheduleRetry(): void {
    if (!this.running || this.pendingRetry) return;
    const delay = this.nextDelayMs;
    this.nextDelayMs = Math.min(this.nextDelayMs * 2, this.maxDelayMs);
    this.pendingRetry = this.scheduler.setTimeout(() => {
      this.pendingRetry = null;
      void this.attempt();
    }, delay);
  }
}
