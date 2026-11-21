import {
  commandGuard,
  commandTarget,
  expectedReadback,
  hasCapability,
  milliseconds,
  operationalRejection,
  readbackHint,
  percentile,
  requiredCapability,
  validateCommand,
  type AircraftCommand,
  type CockpitState,
  type CommandExecution,
  type CommandOutcome,
  type CommandRejection,
  type Milliseconds,
  type ReadbackPredicate,
} from '@remote-cockpit/domain';
import { assertNever } from '@remote-cockpit/shared';
import type { EventBus } from '../events/event-bus';
import type {
  Cancel,
  Clock,
  IAircraftStateService,
  ISimulatorProvider,
  ProviderError,
  Scheduler,
  Unsubscribe,
} from '../ports';

/** ADR-0007: a command counts as failed when the aircraft has not read it back within 1 s. */
export const READBACK_TIMEOUT_MS = 1_000;

export interface CommandServiceOptions {
  readonly provider: Pick<ISimulatorProvider, 'execute' | 'status'>;
  readonly aircraftState: IAircraftStateService;
  readonly eventBus: EventBus;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly newId: () => string;
  readonly readbackTimeoutMs?: number;
  /** Executions kept for `get`/`recent` (default 50). */
  readonly historySize?: number;
  /** Confirmed round trips kept for the latency statistics (default 500). */
  readonly latencyWindow?: number;
}

export interface SubmitOptions {
  /** The pilot confirmed a guarded command (lifted the guard). */
  readonly guardConfirmed?: boolean;
}

/** Submit → read-back round trips of recently confirmed commands (exit criterion: p95 < 150 ms). */
export interface CommandLatencyStats {
  readonly samples: number;
  readonly p50: Milliseconds | null;
  readonly p95: Milliseconds | null;
  readonly max: Milliseconds | null;
}

interface PendingCommand {
  readonly predicate: ReadbackPredicate;
  readonly cancelTimeout: Cancel;
}

export function describeProviderError(error: ProviderError): string {
  switch (error.kind) {
    case 'aborted':
      return 'The simulator request was cancelled.';
    case 'unreachable':
      return `The simulator is not reachable: ${error.detail}`;
    case 'protocol':
    case 'unsupported':
      return error.detail;
    default:
      return assertNever(error);
  }
}

/**
 * Executes aircraft commands with read-back confirmation (ADR-0007, docs §17.5):
 *
 * 1. the command is checked against value invariants, the aircraft (connected, capable), the
 *    operational rules and its guard; a refusal is `rejected`;
 * 2. it is sent to the provider as `pending`, with its expected read-back;
 * 3. every cockpit sample is checked against the pending predicates: a match is `confirmed`;
 * 4. no match within the read-back window, a provider error or a disconnect is `failed`.
 *
 * Every lifecycle change is published as `command.statusChanged`.
 */
export class CommandService {
  private readonly executions = new Map<string, CommandExecution>();
  private readonly pending = new Map<string, PendingCommand>();
  private readonly roundTrips: number[] = [];
  private readonly subscriptions: readonly Unsubscribe[];
  private readonly timeoutMs: number;
  private readonly historySize: number;
  private readonly latencyWindow: number;

  constructor(private readonly options: CommandServiceOptions) {
    this.timeoutMs = options.readbackTimeoutMs ?? READBACK_TIMEOUT_MS;
    this.historySize = options.historySize ?? 50;
    this.latencyWindow = options.latencyWindow ?? 500;
    this.subscriptions = [
      options.eventBus.subscribe('aircraft.cockpitSampled', (event) => {
        this.checkReadbacks(event.state);
      }),
      options.eventBus.subscribe('simulator.connectionChanged', (event) => {
        if (event.status !== 'disconnected') return;
        for (const id of [...this.pending.keys()])
          this.fail(id, { code: 'DISCONNECTED', detail: 'The simulator disconnected.' });
      }),
    ];
  }

  /** Returns the execution: `pending` when sent, `rejected` when refused. */
  submit(command: AircraftCommand, options: SubmitOptions = {}): CommandExecution {
    const guardConfirmed = options.guardConfirmed ?? false;
    const now = this.options.clock.now();
    const base = {
      id: this.options.newId(),
      command,
      target: commandTarget(command),
      guardConfirmed,
      submittedAt: now,
      roundTrip: null,
    };
    const check = this.admit(command, guardConfirmed);
    if (!check.ok) {
      const rejected: CommandExecution = {
        ...base,
        status: 'rejected',
        settledAt: now,
        outcome: check.rejection,
      };
      this.record(rejected);
      return rejected;
    }

    for (const [id, other] of [...this.executions])
      if (other.status === 'pending' && other.target === base.target)
        this.fail(id, { code: 'SUPERSEDED', detail: 'Replaced by a newer command.' });

    const execution: CommandExecution = {
      ...base,
      status: 'pending',
      settledAt: null,
      outcome: null,
    };
    this.pending.set(execution.id, {
      predicate: expectedReadback(command, check.cockpit),
      cancelTimeout: this.options.scheduler.setTimeout(() => {
        this.fail(execution.id, {
          code: 'NO_READBACK',
          detail: [
            `The aircraft did not show the change within ${String(this.timeoutMs)} ms.`,
            readbackHint(command),
          ]
            .filter((part) => part !== null)
            .join(' '),
        });
      }, this.timeoutMs),
    });
    this.record(execution);

    this.options.provider.execute(command).then(
      (result) => {
        if (!result.ok) {
          this.fail(execution.id, {
            code: 'PROVIDER_ERROR',
            detail: describeProviderError(result.error),
          });
          return;
        }
        // An idempotent command may already be satisfied: confirm without waiting for a change.
        const cockpit = this.options.aircraftState.cockpit();
        if (cockpit) this.checkReadbacks(cockpit, execution.id);
      },
      (error: unknown) => {
        this.fail(execution.id, {
          code: 'PROVIDER_ERROR',
          detail: error instanceof Error ? error.message : String(error),
        });
      },
    );
    return execution;
  }

  get(id: string): CommandExecution | null {
    return this.executions.get(id) ?? null;
  }

  /** Newest first. */
  recent(limit = 20): readonly CommandExecution[] {
    return [...this.executions.values()].reverse().slice(0, limit);
  }

  latency(): CommandLatencyStats {
    const value = (p: number) => {
      const result = percentile(this.roundTrips, p);
      return result === null ? null : milliseconds(result);
    };
    return { samples: this.roundTrips.length, p50: value(50), p95: value(95), max: value(100) };
  }

  dispose(): void {
    for (const unsubscribe of this.subscriptions) unsubscribe();
    for (const entry of this.pending.values()) entry.cancelTimeout();
    this.pending.clear();
  }

  private admit(
    command: AircraftCommand,
    guardConfirmed: boolean,
  ):
    | { readonly ok: true; readonly cockpit: CockpitState }
    | { readonly ok: false; readonly rejection: CommandRejection } {
    const refuse = (rejection: CommandRejection) => ({ ok: false as const, rejection });
    const invalid = validateCommand(command);
    if (invalid) return refuse(invalid);
    const connection = this.options.provider.status().connection;
    if (connection !== 'connected' && connection !== 'degraded')
      return refuse({ code: 'NOT_CONNECTED', detail: 'The simulator is not connected.' });
    const aircraft = this.options.aircraftState.detectedAircraft();
    if (!aircraft) return refuse({ code: 'NO_AIRCRAFT', detail: 'No aircraft is loaded.' });
    if (!hasCapability(aircraft.capabilities, requiredCapability(command)))
      return refuse({
        code: 'UNSUPPORTED_BY_AIRCRAFT',
        detail: 'This aircraft does not support this control.',
      });
    const state = this.options.aircraftState.current();
    const cockpit = this.options.aircraftState.cockpit();
    if (!state || !cockpit)
      return refuse({
        code: 'NO_AIRCRAFT_STATE',
        detail: 'Waiting for the aircraft to report its flight deck state.',
      });
    const context = {
      onGround: state.position.onGround,
      groundSpeed: state.position.groundSpeed,
      cockpit,
    };
    const operational = operationalRejection(command, context);
    if (operational) return refuse(operational);
    const guard = commandGuard(command, context);
    if (guard && !guardConfirmed)
      return refuse({
        code: 'GUARD_CONFIRMATION_REQUIRED',
        detail: `${guard.title}: ${guard.detail} Confirm to proceed.`,
      });
    return { ok: true, cockpit };
  }

  private checkReadbacks(state: CockpitState, onlyId?: string): void {
    for (const [id, entry] of [...this.pending]) {
      if (onlyId !== undefined && id !== onlyId) continue;
      if (entry.predicate(state)) this.settle(id, 'confirmed', null);
    }
  }

  private fail(id: string, outcome: CommandOutcome): void {
    this.settle(id, 'failed', outcome);
  }

  private settle(id: string, status: 'confirmed' | 'failed', outcome: CommandOutcome | null) {
    const entry = this.pending.get(id);
    const execution = this.executions.get(id);
    if (!entry || !execution) return;
    entry.cancelTimeout();
    this.pending.delete(id);
    const now = this.options.clock.now();
    const roundTrip = status === 'confirmed' ? milliseconds(now - execution.submittedAt) : null;
    if (roundTrip !== null) {
      this.roundTrips.push(roundTrip);
      if (this.roundTrips.length > this.latencyWindow) this.roundTrips.shift();
    }
    this.record({ ...execution, status, settledAt: now, roundTrip, outcome });
  }

  private record(execution: CommandExecution): void {
    this.executions.delete(execution.id); // re-insert: the map stays in last-change order
    this.executions.set(execution.id, execution);
    for (const [id, old] of this.executions) {
      if (this.executions.size <= this.historySize) break;
      if (old.status !== 'pending') this.executions.delete(id);
    }
    this.options.eventBus.publish({ type: 'command.statusChanged', execution });
  }
}
