import type { CommandExecutionDto, CommandLogDto } from '@remote-cockpit/shared';
import type { AlertInput } from './alert-log';

/**
 * Turns server state into alert inputs (docs/architecture/17 §10.4). Pure, so each rule is
 * tested without React; `useAlertSources` feeds the store with them.
 */

export type LinkState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'apiOffline' }
  | { readonly kind: 'ready'; readonly provider: string; readonly connection: string };

const LINK_TEXT: Readonly<Record<string, string>> = {
  connecting: 'SIM LINK CONNECTING',
  degraded: 'SIM LINK DEGRADED',
  disconnected: 'SIM LINK LOST',
};

/** The simulator link as a condition: a warning while there is no aircraft to talk to. */
export function linkAlerts(link: LinkState): readonly AlertInput[] {
  switch (link.kind) {
    case 'loading':
      return [];
    case 'apiOffline':
      return [
        {
          key: 'api',
          severity: 'warning',
          text: 'SERVER OFFLINE',
          detail: 'The Remote Cockpit server is not reachable.',
          route: '/settings/connections',
        },
      ];
    case 'ready':
      if (link.provider === 'none' || link.connection === 'connected') return [];
      return [
        {
          key: 'sim',
          severity: link.connection === 'disconnected' ? 'warning' : 'caution',
          text: LINK_TEXT[link.connection] ?? 'SIM LINK LOST',
          detail:
            link.connection === 'degraded'
              ? 'Part of the simulator link is down: some controls or data are unavailable.'
              : 'Controls and data are unavailable until the simulator link is back.',
          route: '/settings/connections',
        },
      ];
  }
}

/** Aircraft data older than the staleness threshold while the link is up: values are old. */
export const STALE_ALERT: AlertInput = {
  key: 'position',
  severity: 'caution',
  text: 'AIRCRAFT DATA STALE',
  detail: 'Values on screen are not updating.',
  route: '/settings/diagnostics',
};

/**
 * How long aircraft data must be stale before the STALE toast shows. Longer than the 2 s
 * `STALE_AFTER_MS` that marks values stale on screen: MSFS stalls 1.5–2.5 s on a camera change
 * (more under screen capture) and sends no sample meanwhile, so a 2 s toast fired on every view
 * change. Values still show STALE after 2 s; the toast waits for a real outage.
 */
export const STALE_ALERT_AFTER_MS = 5_000;

/**
 * `receivedAt` is when this client last received a sample, on the client's own clock. Never
 * compare the server's `sampledAt` with the local clock: a device whose clock is a few seconds off
 * the sim PC's would see every sample as stale.
 */
export function staleAlerts(
  receivedAt: number | null,
  now: number,
  connected: boolean,
  staleAfterMs: number,
): readonly AlertInput[] {
  return connected && receivedAt !== null && now - receivedAt > staleAfterMs ? [STALE_ALERT] : [];
}

/** "fcu.altitude" → "FCU ALTITUDE". */
export const targetLabel = (target: string): string =>
  target
    .split('.')
    .map((part) => part.replace(/([a-z])([A-Z0-9])/g, '$1 $2'))
    .join(' ')
    .toUpperCase();

const PAGE_OF_TARGET: readonly (readonly [string, string])[] = [
  ['fcu.', '/flight/fcu'],
  ['autoflight.', '/flight/fcu'],
  ['efis', '/flight/efis'],
  ['radio', '/flight/radio'],
  ['transponder', '/flight/radio'],
  ['light', '/overhead/press-lt'],
  ['engine', '/aircraft/controls'],
  ['apu', '/overhead/press-lt'],
  ['door', '/airport/services'],
  ['groundService', '/airport/services'],
  ['pushback', '/airport/services'],
  ['ground', '/aircraft/controls'],
  ['brakes', '/aircraft/controls'],
];

const routeOf = (target: string): string | null =>
  PAGE_OF_TARGET.find(([prefix]) => target.startsWith(prefix))?.[1] ?? null;

/** A command that settled as failed or rejected, as a one-off caution. */
export function commandAlert(execution: CommandExecutionDto): AlertInput | null {
  if (execution.status !== 'failed' && execution.status !== 'rejected') return null;
  const label = targetLabel(execution.target);
  return {
    key: execution.id,
    severity: 'caution',
    text: execution.status === 'failed' ? `${label} NOT CONFIRMED` : `${label} REFUSED`,
    detail: execution.outcome?.detail ?? null,
    route: routeOf(execution.target),
  };
}

/** Executions newly settled as failed/rejected since `seen` (ids already reported). */
export function newCommandAlerts(
  log: CommandLogDto | undefined,
  seen: ReadonlySet<string>,
): readonly AlertInput[] {
  if (!log) return [];
  return log.recent
    .filter((execution) => !seen.has(execution.id))
    .map(commandAlert)
    .filter((alert): alert is AlertInput => alert !== null);
}
