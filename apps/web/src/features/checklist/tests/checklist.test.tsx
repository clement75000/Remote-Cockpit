import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { MemoryRouter, Routes } from 'react-router';
import type { ChecklistSessionDto, ChecklistSetDto } from '@remote-cockpit/shared';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { applyServerMessage } from '../../../shared/telemetry/bridge';
import { sectionRoutes } from '../../../test-utils/section-routes';
import { NextChecklistIndicator } from '../components/NextChecklistIndicator';
import {
  checklistEntries,
  nextChecklist,
  nextPendingItem,
  statusOf,
  tapStatus,
  withChecklistReset,
  withItemStatus,
} from '../models/checklist-view';

const SET: ChecklistSetDto = {
  id: 'a320-normal',
  title: 'A320 normal checklists',
  checklists: [
    {
      id: 'before-start',
      title: 'BEFORE START',
      phase: 'preflight',
      items: [
        { id: 'doors', challenge: 'DOORS', response: 'CLOSED', sensed: true },
        { id: 'beacon', challenge: 'BEACON', response: 'ON', sensed: true },
        { id: 'takeoff-data', challenge: 'TAKEOFF DATA', response: 'SET', sensed: false },
      ],
    },
    {
      id: 'taxi',
      title: 'TAXI',
      phase: 'taxiOut',
      items: [{ id: 'brakes', challenge: 'BRAKES', response: 'CHECKED', sensed: false }],
    },
    {
      id: 'parking',
      title: 'PARKING',
      phase: 'parked',
      items: [{ id: 'beacon', challenge: 'BEACON', response: 'OFF', sensed: true }],
    },
  ],
};

const session = (overrides: Partial<ChecklistSessionDto> = {}): ChecklistSessionDto => ({
  flightId: 'flight-1',
  startedAt: 0,
  progress: {},
  phase: 'preflight',
  due: 'before-start',
  ...overrides,
});

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
let fetchMock: ReturnType<typeof vi.fn<Fetch>>;
let serverSession: ChecklistSessionDto;

const bodyOf = (init: RequestInit | undefined): unknown =>
  typeof init?.body === 'string' ? JSON.parse(init.body) : null;
/** Requests the checklist pages made (the section's capability lookup is not one of them). */
const calls = () =>
  fetchMock.mock.calls
    .map(([url, init]) => `${init?.method ?? 'GET'} ${url}`)
    .filter((call) => call !== 'GET /api/v1/aircraft');

function renderAt(path: string, initial: ChecklistSessionDto | null = session()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(queryKeys.checklists(), SET);
  if (initial) queryClient.setQueryData(queryKeys.checklistSession(), initial);
  render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <NextChecklistIndicator />
        <Routes>{sectionRoutes()}</Routes>
      </MemoryRouter>
    </AppProviders>,
  );
  const push = (payload: ChecklistSessionDto) => {
    act(() => {
      applyServerMessage(queryClient, {
        v: 1,
        kind: 'event',
        channel: 'checklist',
        seq: 0,
        at: new Date().toISOString(),
        payload,
      });
    });
  };
  return { queryClient, push };
}

beforeEach(() => {
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  usePreferencesStore.setState({ theme: { kind: 'preset', id: 'dark' }, confirmDestructive: true });
  serverSession = session();
  fetchMock = vi.fn<Fetch>((url, init) => {
    const item = /^\/api\/v1\/checklists\/session\/([^/]+)\/items\/([^/]+)$/.exec(url);
    if (item && init?.method === 'PUT') {
      const body = bodyOf(init);
      const status =
        typeof body === 'object' && body !== null && 'status' in body ? body.status : null;
      if (status !== 'pending' && status !== 'checked' && status !== 'skipped') {
        return Promise.resolve(Response.json({}, { status: 400 }));
      }
      serverSession = withItemStatus(serverSession, item[1] ?? '', item[2] ?? '', status);
      return Promise.resolve(Response.json(serverSession));
    }
    if (url === '/api/v1/checklists/session' && init?.method === 'DELETE') {
      serverSession = session({ flightId: 'flight-2' });
      return Promise.resolve(Response.json(serverSession));
    }
    const reset = /^\/api\/v1\/checklists\/session\/([^/]+)$/.exec(url);
    if (reset && init?.method === 'DELETE') {
      serverSession = withChecklistReset(serverSession, reset[1] ?? '');
      return Promise.resolve(Response.json(serverSession));
    }
    return Promise.reject(new TypeError('no network in tests'));
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('checklist models', () => {
  it('turns a tap into the next manual status', () => {
    expect(tapStatus('pending')).toBe('checked');
    expect(tapStatus('sensedComplete')).toBe('checked'); // the pilot confirms the sensor
    expect(tapStatus('checked')).toBe('pending');
    expect(tapStatus('skipped')).toBe('pending');
  });

  it('lists the checklists with progress, due and missed ones', () => {
    const s = session({
      phase: 'taxiOut',
      due: 'taxi',
      progress: { parking: { beacon: 'checked' }, 'before-start': { doors: 'sensedComplete' } },
    });
    expect(checklistEntries(SET, s)).toEqual([
      {
        id: 'before-start',
        title: 'BEFORE START',
        phase: 'preflight',
        done: 1,
        total: 3,
        state: 'missed',
      },
      { id: 'taxi', title: 'TAXI', phase: 'taxiOut', done: 0, total: 1, state: 'due' },
      { id: 'parking', title: 'PARKING', phase: 'parked', done: 1, total: 1, state: 'complete' },
    ]);
    expect(checklistEntries(SET, null).map((entry) => entry.state)).toEqual([
      'open',
      'open',
      'open',
    ]);
  });

  it('finds the next item and the next checklist', () => {
    const [beforeStart] = SET.checklists;
    if (!beforeStart) throw new Error('fixture');
    const s = session({ progress: { 'before-start': { doors: 'checked' } } });
    expect(nextPendingItem(beforeStart, s)?.id).toBe('beacon');
    expect(nextChecklist(SET, 'before-start')?.id).toBe('taxi');
    expect(nextChecklist(SET, 'parking')).toBeNull();
    expect(nextChecklist(SET, 'nope')).toBeNull();
  });

  it('applies item changes and resets like the server', () => {
    const checked = withItemStatus(session(), 'taxi', 'brakes', 'checked');
    expect(statusOf(checked, 'taxi', 'brakes')).toBe('checked');
    expect(statusOf(withItemStatus(checked, 'taxi', 'brakes', 'pending'), 'taxi', 'brakes')).toBe(
      'pending',
    );
    expect(withChecklistReset(checked, 'taxi').progress).toEqual({});
    expect(statusOf(null, 'taxi', 'brakes')).toBe('pending');
  });
});

describe('Operations › Checklists', () => {
  it('opens on the checklist due and shows it in the status strip', () => {
    renderAt('/ops');
    expect(screen.getByRole('heading', { level: 2, name: 'BEFORE START' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Next checklist due: BEFORE START' })).toBeDefined();
    const index = screen.getByRole('navigation', { name: 'Checklists' });
    expect(within(index).getByRole('link', { name: 'BEFORE START, 0 of 3, Due' })).toHaveProperty(
      'ariaCurrent',
      'page',
    );
  });

  it('checks items with a tap and with the big CHECK key, optimistically', async () => {
    renderAt('/ops/checklists/before-start');
    const doors = screen.getByRole('checkbox', { name: 'DOORS, CLOSED' });
    expect(doors.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(doors);
    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', { name: 'DOORS, CLOSED' }).getAttribute('aria-checked'),
      ).toBe('true');
    });
    fireEvent.click(screen.getByRole('button', { name: 'CHECK BEACON … ON' }));
    // The big key always names the line it acts on.
    await screen.findByRole('button', { name: 'CHECK TAKEOFF DATA … SET' });
    fireEvent.click(screen.getByRole('button', { name: 'SKIP' }));
    await waitFor(() => {
      expect(serverSession.progress['before-start']).toEqual({
        doors: 'checked',
        beacon: 'checked',
        'takeoff-data': 'skipped',
      });
    });
    expect(await screen.findByText('Checklist complete')).toBeDefined();
    expect(screen.getByRole('link', { name: 'NEXT: TAXI ›' })).toBeDefined();
  });

  it('shows items the aircraft sensed, pushed by the server', async () => {
    const { push } = renderAt('/ops/checklists/before-start');
    expect(screen.getAllByText('Sensed')).toHaveLength(2);
    push(session({ progress: { 'before-start': { beacon: 'sensedComplete' } } }));
    const beacon = screen.getByRole('checkbox', { name: 'BEACON, ON' });
    await waitFor(() => {
      expect(beacon.getAttribute('aria-checked')).toBe('true');
    });
    expect(within(beacon).getByText('Auto')).toBeDefined();
  });

  it('rolls back a tap the server never saw', async () => {
    fetchMock.mockImplementation(() => Promise.reject(new TypeError('offline')));
    renderAt('/ops/checklists/taxi', session({ due: 'taxi' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'BRAKES, CHECKED' }));
    expect(await screen.findByText(/Not saved/)).toBeDefined();
    expect(
      screen.getByRole('checkbox', { name: 'BRAKES, CHECKED' }).getAttribute('aria-checked'),
    ).toBe('false');
  });

  it('resets a checklist and starts a new flight only after confirmation', async () => {
    serverSession = session({ progress: { taxi: { brakes: 'checked' } } });
    renderAt('/ops/checklists/taxi', serverSession);
    fireEvent.click(screen.getByRole('button', { name: 'More checklist actions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'RESET' }));
    const dialog = await screen.findByRole('alertdialog', { hidden: true });
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Cancel', hidden: true }));
    expect(calls()).toEqual([]);
    // The first dialog and menu must be gone before the second round (slow runs: coverage).
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    fireEvent.click(screen.getByRole('button', { name: 'More checklist actions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'RESET' }));
    fireEvent.click(
      // While the menu hands focus back, Fluent's modalizer can briefly mark the dialog hidden.
      await within(await screen.findByRole('alertdialog', { hidden: true })).findByRole('button', {
        name: 'Reset',
        hidden: true,
      }),
    );
    await waitFor(() => {
      expect(calls()).toEqual(['DELETE /api/v1/checklists/session/taxi']);
    });

    fireEvent.click(screen.getByRole('button', { name: 'New flight' }));
    fireEvent.click(
      await within(await screen.findByRole('alertdialog', { hidden: true })).findByRole('button', {
        name: 'New flight',
        hidden: true,
      }),
    );
    await waitFor(() => {
      expect(calls()).toContain('DELETE /api/v1/checklists/session');
    });
  });

  it('shows nothing in the status strip when nothing is due', () => {
    renderAt('/ops/checklists', session({ due: null }));
    expect(screen.queryByRole('link', { name: /Next checklist due/ })).toBeNull();
  });
});
