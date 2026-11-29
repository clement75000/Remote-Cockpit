import { useEffect, useRef } from 'react';
import { STALE_AFTER_MS } from '@remote-cockpit/domain';
import {
  useAircraftState,
  useSimulatorConnection,
} from '../../../shared/api/use-telemetry-queries';
import { useNow } from '../../../shared/hooks/use-now';
import { useChecklistDefinitions, useChecklistSession } from '../../checklist';
import { useCommandLog } from '../../flight-deck';
import {
  STALE_ALERT,
  linkAlerts,
  newCommandAlerts,
  staleAlerts,
  type LinkState,
} from '../models/alert-sources';
import { useAlertStore } from '../state/alert-store';

function useLinkState(): LinkState {
  const connection = useSimulatorConnection();
  if (connection.isError) return { kind: 'apiOffline' };
  if (!connection.data) return { kind: 'loading' };
  return {
    kind: 'ready',
    provider: connection.data.provider,
    connection: connection.data.connection,
  };
}

/** Link lost / stale data: conditions, kept in step every second. */
function useLinkAndTelemetry(): void {
  const sync = useAlertStore((state) => state.sync);
  const notify = useAlertStore((state) => state.notify);
  const link = useLinkState();
  const kind = link.kind;
  const provider = link.kind === 'ready' ? link.provider : '';
  const connection = link.kind === 'ready' ? link.connection : '';
  const connected = connection === 'connected';
  const wasDown = useRef(false);
  useEffect(() => {
    const state: LinkState = kind === 'ready' ? { kind, provider, connection } : { kind };
    const inputs = linkAlerts(state);
    sync('link', inputs);
    if (inputs.length > 0) wasDown.current = true;
    else if (wasDown.current && kind === 'ready') {
      wasDown.current = false;
      notify('link', { key: 'restored', severity: 'advisory', text: 'SIM LINK RESTORED' });
    }
  }, [kind, provider, connection, sync, notify]);

  // Client receive time, not the server's sampledAt: the two clocks may differ by seconds.
  const aircraftState = useAircraftState();
  const receivedAt = aircraftState.data ? aircraftState.dataUpdatedAt : null;
  const now = useNow(1_000);
  const stale = staleAlerts(receivedAt, now, connected, STALE_AFTER_MS).length > 0;
  useEffect(() => {
    sync('telemetry', stale ? [STALE_ALERT] : []);
  }, [stale, sync]);
}

/** Commands not confirmed or refused, reported once each. Earlier failures are not replayed. */
function useCommandEvents(): void {
  const notify = useAlertStore((state) => state.notify);
  const log = useCommandLog().data;
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!log) return;
    const settled = log.recent.filter((execution) => execution.status !== 'pending');
    if (seen.current === null) {
      seen.current = new Set(settled.map((execution) => execution.id));
      return;
    }
    for (const alert of newCommandAlerts(log, seen.current)) notify('command', alert);
    for (const execution of settled) seen.current.add(execution.id);
  }, [log, notify]);
}

/** A new checklist due: an advisory with a link to it. */
function useChecklistEvents(): void {
  const notify = useAlertStore((state) => state.notify);
  const due = useChecklistSession().data?.due ?? null;
  const definitions = useChecklistDefinitions().data;
  const previous = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (previous.current === undefined) {
      previous.current = due;
      return;
    }
    if (due === previous.current) return;
    previous.current = due;
    const title = definitions?.checklists.find((checklist) => checklist.id === due)?.title;
    if (due && title)
      notify('checklist', {
        key: due,
        severity: 'advisory',
        text: `CHECKLIST DUE: ${title}`,
        route: `/ops/checklists/${encodeURIComponent(due)}`,
      });
  }, [due, definitions, notify]);
}

/** Feeds the global alert log from every source (mounted once, in the shell). */
export function useAlertSources(): void {
  useLinkAndTelemetry();
  useCommandEvents();
  useChecklistEvents();
}
