import type { AnnunciatorState, SwitchSelectorState } from '@remote-cockpit/ui';
import type { CommandExecutionDto, CommandLogDto } from '@remote-cockpit/shared';

/** What a control shows about the last command sent to it. */
export type ControlStatus = 'idle' | 'pending' | 'confirmed' | 'failed' | 'rejected';

export interface ControlLifecycle {
  readonly status: ControlStatus;
  /** Why it failed or was refused, for the pilot. */
  readonly detail: string | null;
}

const IDLE: ControlLifecycle = { status: 'idle', detail: null };

/**
 * Lifecycle of the control acting on `targets` (domain `commandTarget`): `sending` lists targets
 * whose POST is still in flight (the pending overlay, docs §16.3); otherwise the latest entry of
 * the server's command log decides. The log is newest-change first. Executions listed in `past`
 * settled before the page opened: they are old news (the alert stack keeps them), so the control
 * shows idle instead of replaying their failure every time the page is loaded.
 */
export function controlLifecycle(
  log: CommandLogDto | undefined,
  targets: readonly string[],
  sending: readonly string[],
  past: ReadonlySet<string> = new Set(),
): ControlLifecycle {
  if (targets.some((target) => sending.includes(target)))
    return { status: 'pending', detail: null };
  const latest = latestExecution(log, targets);
  if (!latest || past.has(latest.id)) return IDLE;
  return { status: latest.status, detail: latest.outcome?.detail ?? null };
}

/** Ids of the log's settled executions: what had already happened when a page opened. */
export function settledIds(log: CommandLogDto): ReadonlySet<string> {
  return new Set(log.recent.filter((e) => e.status !== 'pending').map((e) => e.id));
}

export function latestExecution(
  log: CommandLogDto | undefined,
  targets: readonly string[],
): CommandExecutionDto | null {
  return log?.recent.find((execution) => targets.includes(execution.target)) ?? null;
}

const unsettled = (lifecycle: ControlLifecycle) =>
  lifecycle.status === 'failed' || lifecycle.status === 'rejected';

/** Lighted pushbutton: the bar is the read-back (`lit`); the state tells the command's fate. */
export function annunciator(
  lit: boolean,
  lifecycle: ControlLifecycle,
): { readonly state: AnnunciatorState; readonly lit: boolean } {
  if (lifecycle.status === 'pending') return { state: 'pending', lit };
  if (unsettled(lifecycle)) return { state: 'failed', lit };
  return { state: lit ? 'on' : 'off', lit };
}

export const selectorState = (lifecycle: ControlLifecycle): SwitchSelectorState =>
  lifecycle.status === 'pending' ? 'pending' : unsettled(lifecycle) ? 'failed' : 'idle';

/** Status line under a control: words, never colour alone. */
export function lifecycleText(lifecycle: ControlLifecycle): string {
  switch (lifecycle.status) {
    case 'idle':
      return '';
    case 'pending':
      return 'SENDING…';
    case 'confirmed':
      return 'CONFIRMED';
    case 'failed':
      return `NOT CONFIRMED${lifecycle.detail ? `: ${lifecycle.detail}` : ''}`;
    case 'rejected':
      return `REFUSED${lifecycle.detail ? `: ${lifecycle.detail}` : ''}`;
  }
}
