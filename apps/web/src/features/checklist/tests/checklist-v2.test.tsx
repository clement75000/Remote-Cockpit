import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { MemoryRouter, Routes } from 'react-router';
import type { ChecklistSessionDto, ChecklistSetDto } from '@remote-cockpit/shared';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { sectionRoutes } from '../../../test-utils/section-routes';
import { useCheckNextShortcut } from '../hooks/use-check-next-shortcut';
import {
  checklistProgress,
  flightProgress,
  itemSegments,
  previousChecklist,
} from '../models/checklist-view';

const SET: ChecklistSetDto = {
  id: 'a32nx',
  title: 'A320',
  checklists: [
    {
      id: 'before-start',
      title: 'BEFORE START',
      phase: 'preflight',
      items: [
        { id: 'adirs', challenge: 'ADIRS', response: 'NAV', sensed: true },
        { id: 'fuel', challenge: 'FUEL QTY', response: 'CHECK', sensed: false },
        { id: 'beacon', challenge: 'BEACON', response: 'ON', sensed: true },
      ],
    },
    {
      id: 'after-start',
      title: 'AFTER START',
      phase: 'taxiOut',
      items: [{ id: 'apu', challenge: 'APU BLEED', response: 'OFF', sensed: true }],
    },
  ],
};

const session = (progress: ChecklistSessionDto['progress'] = {}): ChecklistSessionDto => ({
  flightId: 'f1',
  startedAt: 0,
  progress,
  phase: 'preflight',
  due: 'before-start',
});

describe('checklist v2 models', () => {
  it('gives one segment per line, the next one current, and the progress', () => {
    const [first] = SET.checklists;
    if (!first) throw new Error('no checklist');
    const s = session({ 'before-start': { adirs: 'checked', fuel: 'skipped' } });
    expect(itemSegments(first, s)).toEqual(['done', 'skipped', 'current']);
    expect(checklistProgress(first, s)).toEqual({ done: 2, total: 3, percent: 67 });
    expect(flightProgress(SET, s)).toEqual({ done: 0, total: 2, percent: 0 });
    expect(previousChecklist(SET, 'after-start')?.id).toBe('before-start');
    expect(previousChecklist(SET, 'before-start')).toBeNull();
  });
});

describe('checklist v2 page', () => {
  type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
  let fetchMock: ReturnType<typeof vi.fn<Fetch>>;
  const puts = () =>
    fetchMock.mock.calls
      .filter(([, init]) => init?.method === 'PUT')
      .map(([url, init]) => `${url} ${typeof init?.body === 'string' ? init.body : ''}`);

  beforeEach(() => {
    usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
    fetchMock = vi.fn<Fetch>(() => Promise.resolve(Response.json(session())));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function Shortcut() {
    useCheckNextShortcut();
    return null;
  }

  const renderAt = (path: string, initial = session()) => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(queryKeys.checklists(), SET);
    queryClient.setQueryData(queryKeys.checklistSession(), initial);
    render(
      <AppProviders queryClient={queryClient}>
        <MemoryRouter initialEntries={[path]}>
          <Shortcut />
          <Routes>{sectionRoutes()}</Routes>
        </MemoryRouter>
      </AppProviders>,
    );
  };

  it('shows the flight progress and the previous and next checklists', () => {
    renderAt('/ops/checklists/after-start');
    expect(screen.getByText('FLIGHT 0/2 lists · 0 %')).toBeDefined();
    expect(screen.getByRole('link', { name: '‹ BEFORE START' })).toBeDefined();
    expect(screen.getByRole('progressbar', { name: 'AFTER START progress' })).toBeDefined();
  });

  it('reads one line at a time in focus mode, by touch and keyboard', async () => {
    renderAt('/ops/checklists/before-start', session({ 'before-start': { adirs: 'checked' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Focus mode' }));
    const focus = screen.getByRole('dialog', { name: 'BEFORE START' });
    expect(within(focus).getByText('FUEL QTY')).toBeDefined();
    expect(within(focus).getByText('✓ ADIRS … NAV')).toBeDefined();
    fireEvent.click(within(focus).getByRole('button', { name: 'Check FUEL QTY, CHECK' }));
    fireEvent.keyDown(window, { key: 's' });
    fireEvent.click(within(focus).getByRole('button', { name: '◀ BACK' }));
    await waitFor(() => {
      expect(puts()).toEqual([
        '/api/v1/checklists/session/before-start/items/fuel {"status":"checked"}',
        expect.stringContaining('/items/'),
        expect.stringContaining('{"status":"pending"}'),
      ]);
    });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'BEFORE START' })).toBeNull();
  });

  it('checks the next line of the checklist due with Alt+C from any page', async () => {
    renderAt('/ops/weather');
    fireEvent.keyDown(window, { key: 'c', code: 'KeyC', altKey: true });
    await waitFor(() => {
      expect(puts()).toEqual([
        '/api/v1/checklists/session/before-start/items/adirs {"status":"checked"}',
      ]);
    });
  });

  it('opens in focus mode on a phone', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 599px)',
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    renderAt('/ops/checklists/before-start');
    expect(screen.getByRole('dialog', { name: 'BEFORE START' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Leave focus mode' }));
    expect(screen.queryByRole('dialog', { name: 'BEFORE START' })).toBeNull();
  });
});
