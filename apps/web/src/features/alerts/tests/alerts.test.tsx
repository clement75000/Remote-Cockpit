import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { STALE_AFTER_MS } from '@remote-cockpit/domain';
import { AppProviders } from '../../../app/AppProviders';
import { execution, log } from '../../flight-deck/tests/fixtures';
import { AlertCounter } from '../components/AlertCounter';
import { AlertStack } from '../components/AlertStack';
import {
  EVENT_SHOWN_MS,
  MAX_ENTRIES,
  alertCount,
  dismissAlert,
  notifyAlert,
  recentAlerts,
  shownAlerts,
  syncAlerts,
  type AlertEntry,
} from '../models/alert-log';
import { quietHere, samePage } from '../models/alert-placement';
import {
  STALE_ALERT,
  STALE_ALERT_AFTER_MS,
  commandAlert,
  linkAlerts,
  newCommandAlerts,
  staleAlerts,
  targetLabel,
} from '../models/alert-sources';
import { useAlertStore } from '../state/alert-store';

const HOLD = { key: 'hs:26R', severity: 'warning', text: 'HOLD SHORT 26R' } as const;
const OFF = { key: 'off', severity: 'caution', text: 'OFF ROUTE' } as const;

describe('alert log', () => {
  it('raises, updates and resolves the conditions of a source', () => {
    let entries: readonly AlertEntry[] = [];
    entries = syncAlerts(entries, 'taxi', [HOLD, OFF], 1_000);
    expect(entries.map((e) => [e.key, e.active])).toEqual([
      ['hs:26R', true],
      ['off', true],
    ]);
    expect(syncAlerts(entries, 'taxi', [HOLD, OFF], 2_000)).toBe(entries);
    entries = syncAlerts(entries, 'taxi', [{ ...OFF, severity: 'warning' }], 3_000);
    expect(entries.map((e) => [e.key, e.active, e.severity])).toEqual([
      ['hs:26R', false, 'warning'],
      ['off', true, 'warning'],
    ]);
    // Another source's conditions are untouched.
    entries = syncAlerts(entries, 'link', [], 4_000);
    expect(alertCount(entries)).toEqual({ count: 1, worst: 'warning' });
    // A condition back after it ended is a new entry.
    entries = syncAlerts(entries, 'taxi', [HOLD, OFF], 5_000);
    expect(entries.filter((e) => e.key === 'hs:26R')).toHaveLength(2);
  });

  it('shows conditions and recent events, most severe first, and keeps a bounded history', () => {
    let entries: readonly AlertEntry[] = [];
    entries = notifyAlert(entries, 'command', { key: 'c1', severity: 'caution', text: 'X' }, 0);
    entries = syncAlerts(entries, 'link', [{ key: 'sim', severity: 'warning', text: 'LOST' }], 10);
    expect(shownAlerts(entries, 100).map((e) => e.text)).toEqual(['LOST', 'X']);
    expect(shownAlerts(entries, EVENT_SHOWN_MS + 1).map((e) => e.text)).toEqual(['LOST']);
    const [lost] = shownAlerts(entries, 100);
    entries = dismissAlert(entries, lost?.id ?? '');
    expect(shownAlerts(entries, 100).map((e) => e.text)).toEqual(['X']);
    expect(alertCount(entries)).toEqual({ count: 0, worst: null });
    expect(recentAlerts(entries, 1).map((e) => e.text)).toEqual(['LOST']);
    for (let i = 0; i < MAX_ENTRIES + 5; i++)
      entries = notifyAlert(
        entries,
        'command',
        { key: `k${String(i)}`, severity: 'advisory', text: 'Y' },
        i,
      );
    expect(entries).toHaveLength(MAX_ENTRIES);
  });

  it('counts cautions apart from warnings and ignores advisories', () => {
    const entries = syncAlerts(
      [],
      'telemetry',
      [STALE_ALERT, { key: 'a', severity: 'advisory', text: 'A' }],
      0,
    );
    expect(alertCount(entries)).toEqual({ count: 1, worst: 'caution' });
  });
});

describe('alert placement', () => {
  it('quiets cautions on the panels, on Home and on the page the alert opens', () => {
    const due = { route: '/ops/checklists/taxi' };
    expect(quietHere(due, '/ops/checklists', false)).toBe(true);
    expect(quietHere(due, '/ops/checklists/cruise', false)).toBe(true);
    expect(quietHere(due, '/', false)).toBe(true);
    expect(quietHere(due, '/ops/performance', false)).toBe(false);
    expect(quietHere({ route: null }, '/flight/plan', false)).toBe(false);
    expect(quietHere({ route: null }, '/flight/fcu', true)).toBe(true);
  });

  it('compares section and page, not what follows', () => {
    expect(samePage('/ops/checklists/taxi', '/ops/checklists')).toBe(true);
    expect(samePage('/airport/taxi', '/airport/info')).toBe(false);
    expect(samePage('/', '/')).toBe(false);
  });
});

describe('alert sources', () => {
  it('turns the link state into a condition', () => {
    expect(linkAlerts({ kind: 'loading' })).toEqual([]);
    expect(linkAlerts({ kind: 'apiOffline' })[0]?.text).toBe('SERVER OFFLINE');
    expect(linkAlerts({ kind: 'ready', provider: 'mock', connection: 'connected' })).toEqual([]);
    expect(linkAlerts({ kind: 'ready', provider: 'none', connection: 'disconnected' })).toEqual([]);
    const lost = linkAlerts({ kind: 'ready', provider: 'simbridge', connection: 'disconnected' });
    expect(lost[0]).toMatchObject({ severity: 'warning', text: 'SIM LINK LOST' });
    const degraded = linkAlerts({ kind: 'ready', provider: 'simbridge', connection: 'degraded' });
    expect(degraded[0]).toMatchObject({ severity: 'caution', text: 'SIM LINK DEGRADED' });
  });

  it('flags stale aircraft data only while connected', () => {
    expect(staleAlerts(0, 10_000, true, 2_000)).toEqual([STALE_ALERT]);
    expect(staleAlerts(9_000, 10_000, true, 2_000)).toEqual([]);
    expect(staleAlerts(0, 10_000, false, 2_000)).toEqual([]);
    expect(staleAlerts(null, 10_000, true, 2_000)).toEqual([]);
  });

  it('does not toast a sim stall of a few seconds (a camera change), only a real outage', () => {
    // MSFS sends nothing for 1.5–2.5 s on a view change: values show STALE, the toast waits.
    expect(STALE_ALERT_AFTER_MS).toBeGreaterThan(STALE_AFTER_MS);
    expect(staleAlerts(0, 3_000, true, STALE_ALERT_AFTER_MS)).toEqual([]);
    expect(staleAlerts(0, STALE_ALERT_AFTER_MS + 1, true, STALE_ALERT_AFTER_MS)).toEqual([
      STALE_ALERT,
    ]);
  });

  it('reports a failed or refused command once, with its page', () => {
    expect(targetLabel('fcu.verticalSpeed')).toBe('FCU VERTICAL SPEED');
    const failed = execution({
      id: 'x1',
      status: 'failed',
      outcome: { code: 'NO_READBACK', detail: 'No change.' },
    });
    expect(commandAlert(failed)).toMatchObject({
      text: 'FCU ALTITUDE NOT CONFIRMED',
      detail: 'No change.',
      route: '/flight/fcu',
    });
    expect(commandAlert({ ...failed, status: 'rejected', target: 'door.cargo' })).toMatchObject({
      text: 'DOOR CARGO REFUSED',
      route: '/airport/services',
    });
    expect(commandAlert({ ...failed, status: 'confirmed' })).toBeNull();
    expect(commandAlert({ ...failed, target: 'something.else' })?.route).toBeNull();
    expect(newCommandAlerts(log(failed), new Set(['x1']))).toEqual([]);
    expect(newCommandAlerts(log(failed), new Set())).toHaveLength(1);
    expect(newCommandAlerts(undefined, new Set())).toEqual([]);
  });
});

describe('alert stack and counter', () => {
  beforeEach(() => {
    useAlertStore.setState({ entries: [], listOpen: false });
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('no network'))),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const renderStack = (path = '/flight/plan') =>
    render(
      <AppProviders queryClient={new QueryClient()}>
        <MemoryRouter initialEntries={[path]}>
          <AlertCounter />
          <AlertStack />
        </MemoryRouter>
      </AppProviders>,
    );

  it('announces warnings assertively, the rest politely, and dismisses them', () => {
    act(() => {
      useAlertStore.getState().sync('link', [
        {
          key: 'sim',
          severity: 'warning',
          text: 'SIM LINK LOST',
          route: '/settings/connections',
        },
      ]);
      useAlertStore
        .getState()
        .notify('command', { key: 'c', severity: 'caution', text: 'AP1 NOT CONFIRMED' });
    });
    renderStack();
    expect(within(screen.getByRole('alert')).getByText('SIM LINK LOST')).toBeDefined();
    expect(within(screen.getByRole('status')).getByText('AP1 NOT CONFIRMED')).toBeDefined();
    expect(screen.getByRole('link', { name: /SIM LINK LOST/ }).getAttribute('href')).toBe(
      '/settings/connections',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss SIM LINK LOST' }));
    expect(screen.queryByText('SIM LINK LOST')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Alerts, none active' }));
    expect(screen.getByRole('heading', { name: 'ALL ALERTS' })).toBeDefined();
    expect(screen.getByText('SIM LINK LOST')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('heading', { name: 'ALL ALERTS' })).toBeNull();
  });

  it('keeps cautions in the counter on Home and on their own page, never warnings', () => {
    act(() => {
      useAlertStore
        .getState()
        .sync('link', [{ key: 'sim', severity: 'warning', text: 'SIM LINK LOST' }]);
      useAlertStore.getState().notify('checklist', {
        key: 'due',
        severity: 'advisory',
        text: 'CHECKLIST DUE: TAXI',
        route: '/ops/checklists/taxi',
      });
    });
    renderStack('/ops/checklists/before-start');
    expect(screen.queryByText('CHECKLIST DUE: TAXI')).toBeNull();
    expect(screen.getByText('SIM LINK LOST')).toBeDefined();
  });

  it('leaves the taxi alerts to the map on the map pages', () => {
    act(() => {
      useAlertStore.getState().sync('taxi', [HOLD]);
    });
    renderStack('/airport/taxi');
    expect(screen.queryByText('HOLD SHORT 26R')).toBeNull();
    expect(screen.getByRole('button', { name: /1 active alert, worst warning/ })).toBeDefined();
  });
});
