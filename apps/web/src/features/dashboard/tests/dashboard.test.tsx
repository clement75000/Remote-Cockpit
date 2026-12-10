import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { ChecklistSessionDto, ChecklistSetDto } from '@remote-cockpit/shared';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { useLayoutStore } from '../../../shared/state/layout-store';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { AUTOFLIGHT, IDENTITY, SYSTEMS, log, position } from '../../flight-deck/tests/fixtures';
import { PHASE_PROFILES } from '../../phase/models/phase-profile';
import { DashboardPage } from '../components/DashboardPage';
import {
  ETA_MIN_GS_KT,
  aircraftReadouts,
  autoflightSummary,
  progressView,
  shortcutKeys,
  stateReadouts,
  type RouteSummary,
} from '../models/dashboard-view';

const SET: ChecklistSetDto = {
  id: 'a32nx',
  title: 'A320 normal checklists',
  checklists: [
    {
      id: 'before-start',
      title: 'BEFORE START',
      phase: 'preflight',
      items: [
        { id: 'adirs', challenge: 'ADIRS', response: 'NAV', sensed: true },
        { id: 'fuel', challenge: 'FUEL QTY', response: 'CHECK', sensed: false },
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

const SESSION: ChecklistSessionDto = {
  flightId: 'f1',
  startedAt: 0,
  progress: { 'before-start': { adirs: 'checked' } },
  phase: 'preflight',
  due: 'before-start',
};

const PLAN: RouteSummary = {
  origin: { icao: 'LFPG' },
  destination: { icao: 'EGLL' },
  totalDistanceNm: 200,
};

describe('dashboard view models', () => {
  it('reads the aircraft state, with a trend above 300 fpm and dashes without data', () => {
    const climbing = { ...position({ groundSpeed: 300 }).position, verticalSpeed: 1800 };
    const readouts = aircraftReadouts(climbing);
    expect(readouts.map((r) => r.label)).toEqual(['IAS', 'ALT', 'V/S', 'HDG', 'GS']);
    expect(readouts[1]?.trend).toBe('▲');
    expect(aircraftReadouts({ ...climbing, verticalSpeed: -1000 })[1]?.trend).toBe('▼');
    expect(aircraftReadouts({ ...climbing, verticalSpeed: 100 })[1]?.trend).toBeNull();
    expect(aircraftReadouts(null).every((r) => r.value === null)).toBe(true);
  });

  it('reads the taxi on the ground and the flight in the air', () => {
    const p = position({ groundSpeed: 18 }).position;
    const taxi = stateReadouts('taxiOut', p, SYSTEMS);
    expect(taxi.map((r) => r.label)).toEqual(['GS', 'HDG', 'PARK BRK', 'A/BRK', 'FLAPS', 'ENG']);
    const brakeSet = { ...SYSTEMS, ground: { ...SYSTEMS.ground, parkingBrake: true } };
    expect(stateReadouts('taxiOut', p, brakeSet)[2]).toMatchObject({
      value: 'SET',
      tone: 'caution',
    });
    expect(stateReadouts('parking', p, brakeSet)[2]).toMatchObject({
      value: 'SET',
      tone: 'neutral',
    });
    expect(stateReadouts('cruise', p, SYSTEMS).map((r) => r.label)).toEqual([
      'IAS',
      'ALT',
      'V/S',
      'HDG',
      'GS',
      'GEAR',
    ]);
    expect(stateReadouts(null, p, SYSTEMS)).toHaveLength(6);
    expect(stateReadouts('taxiOut', null, null).every((r) => r.value === null)).toBe(true);
  });

  it('tells A/THR armed from active and selected targets from managed ones', () => {
    const armed = autoflightSummary({ ...AUTOFLIGHT, autothrust: 'armed' });
    expect(armed.buttons.find((b) => b.label === 'A/THR')?.state).toBe('armed');
    const active = autoflightSummary({ ...AUTOFLIGHT, autothrust: 'active' });
    expect(active.buttons.find((b) => b.label === 'A/THR')?.state).toBe('engaged');
    const managed = autoflightSummary({ ...AUTOFLIGHT, speedManaged: true, selectedSpeed: null });
    expect(managed.targets[0]).toEqual({ label: 'SPD', value: null, managed: true });
    const mach = autoflightSummary({
      ...AUTOFLIGHT,
      speedUnit: 'mach',
      speedManaged: false,
      selectedMach: 0.78,
      headingManaged: false,
      selectedHeading: 90,
    });
    expect(mach.targets.slice(0, 2)).toEqual([
      { label: 'MACH', value: '.78', managed: false },
      { label: 'HDG', value: '090', managed: false },
    ]);
  });

  it('places the aircraft on the route and gives an ETA only at speed', () => {
    const plan = PLAN;
    const at = Date.UTC(2026, 0, 1, 14, 0);
    const progress = {
      planId: 'p',
      activeLegIndex: 1,
      distanceToNextNm: 10,
      crossTrackNm: 0,
      timeToNextS: 60,
      distanceToDestinationNm: 50,
      complete: false,
    };
    const fast = { ...position({ groundSpeed: 300 }).position };
    expect(progressView(plan, progress, fast, at)).toEqual({
      origin: 'LFPG',
      destination: 'EGLL',
      fraction: 0.75,
      toGoNm: 50,
      eta: '14:10Z',
    });
    const slow = { ...fast, groundSpeed: ETA_MIN_GS_KT - 1 };
    expect(progressView(plan, progress, slow, at)?.eta).toBeNull();
    expect(progressView(plan, null, fast, at)).toMatchObject({ fraction: 0, toGoNm: null });
    expect(progressView(null, progress, fast, at)).toBeNull();
  });

  it('keeps four phase keys in place and adds RESUME for another page', () => {
    expect(shortcutKeys(PHASE_PROFILES.cruise, null).map((k) => k.label)).toEqual([
      'FCU',
      'F-PLN',
      'WX',
      'ATIS',
    ]);
    expect(shortcutKeys(PHASE_PROFILES.cruise, '/flight/fcu')).toHaveLength(4);
    expect(shortcutKeys(null, '/aircraft/overhead').at(-1)).toEqual({
      label: 'RESUME OVERHEAD',
      to: '/aircraft/overhead',
      icon: 'next',
    });
    expect(shortcutKeys(PHASE_PROFILES.cruise, null).map((k) => k.icon)).toEqual([
      'fcu',
      'flightPlan',
      'weather',
      'atis',
    ]);
  });
});

describe('Home', () => {
  type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
  let fetchMock: ReturnType<typeof vi.fn<Fetch>>;
  beforeEach(() => {
    usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
    useLayoutStore.setState({ lastPageBySection: {}, lastPage: null, pinned: null });
    fetchMock = vi.fn<Fetch>(() => Promise.resolve(Response.json(SESSION)));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const renderHome = (session: ChecklistSessionDto = SESSION) => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(queryKeys.aircraftIdentity(), IDENTITY);
    queryClient.setQueryData(queryKeys.aircraftState(), position({ groundSpeed: 0 }));
    queryClient.setQueryData(queryKeys.autoflight(), AUTOFLIGHT);
    queryClient.setQueryData(queryKeys.systems(), SYSTEMS);
    queryClient.setQueryData(queryKeys.commandLog(), log());
    queryClient.setQueryData(queryKeys.checklists(), SET);
    queryClient.setQueryData(queryKeys.checklistSession(), session);
    queryClient.setQueryData(queryKeys.flightPlan(), null);
    render(
      <AppProviders queryClient={queryClient}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </AppProviders>,
    );
  };

  it('shows the state, the checklist due and checks its next line in one touch', async () => {
    renderHome();
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeDefined();
    expect(screen.getByRole('progressbar', { name: 'BEFORE START progress' })).toBeDefined();
    expect(screen.getByText('1 / 2 · 50 %')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Check FUEL QTY, CHECK' }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            url === '/api/v1/checklists/session/before-start/items/fuel' && init?.method === 'PUT',
        ),
      ).toBe(true);
    });
    expect(screen.getByRole('link', { name: 'LOAD FLIGHT PLAN ›' })).toBeDefined();
    const shortcuts = screen.getByRole('navigation', { name: 'Shortcuts' });
    expect(within(shortcuts).getAllByRole('link')).toHaveLength(4);
    expect(screen.getByRole('listitem', { name: 'Autothrust, armed' })).toBeDefined();
  });

  it('drops NEXT and ALERTS in the sterile takeoff phase', () => {
    renderHome({ ...SESSION, phase: 'takeoff' });
    expect(screen.queryByRole('heading', { name: 'NEXT' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'ALERTS' })).toBeNull();
    expect(screen.getByRole('listitem', { current: 'step' }).textContent).toBe('T/O');
  });

  it('suggests what the turnaround still needs', () => {
    renderHome();
    const next = screen.getByRole('heading', { name: 'NEXT' }).closest('section');
    expect(next?.textContent).toContain('Load the flight plan');
  });
});
