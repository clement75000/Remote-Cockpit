import type { Brand } from '@remote-cockpit/shared';
import type { Timestamp } from '../units';
import type { RejectionCode } from './command-rules';
import type { AircraftCommand } from './commands';

/** A duration in milliseconds. */
export type Milliseconds = Brand<number, 'Milliseconds'>;

export const milliseconds = (value: number): Milliseconds => {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(
      `Milliseconds must be a finite, non-negative number, got ${String(value)}`,
    );
  }
  return value as Milliseconds;
};

/** `pending → confirmed | failed | rejected` (ADR-0007). */
export type CommandStatus = 'pending' | 'confirmed' | 'failed' | 'rejected';

export type FailureCode =
  /** The aircraft did not show the expected state within the read-back window. */
  | 'NO_READBACK'
  /** The simulator could not take the command. */
  | 'PROVIDER_ERROR'
  /** A newer command for the same control replaced it before it was read back. */
  | 'SUPERSEDED'
  /** The simulator disconnected while the command was pending. */
  | 'DISCONNECTED';

export interface CommandOutcome {
  readonly code: RejectionCode | FailureCode;
  readonly detail: string;
}

/** One command through its lifecycle (aggregate `CommandExecution`, docs §6.5). */
export interface CommandExecution {
  readonly id: string;
  readonly command: AircraftCommand;
  readonly target: string;
  readonly status: CommandStatus;
  /** The pilot lifted the guard for this command. */
  readonly guardConfirmed: boolean;
  readonly submittedAt: Timestamp;
  readonly settledAt: Timestamp | null;
  /** Submit → read-back, for confirmed commands. */
  readonly roundTrip: Milliseconds | null;
  /** Why the command failed or was rejected. */
  readonly outcome: CommandOutcome | null;
}

export const isSettled = (execution: Pick<CommandExecution, 'status'>): boolean =>
  execution.status !== 'pending';

/** Nearest-rank percentile (0 < p ≤ 100) of a sample; `null` for an empty sample. */
export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length, Math.max(1, Math.ceil((p / 100) * sorted.length)));
  return sorted[rank - 1] ?? null;
}
