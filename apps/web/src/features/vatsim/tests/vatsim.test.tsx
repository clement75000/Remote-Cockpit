import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { MemoryRouter, Routes } from 'react-router';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { cellCentre, positionCell } from '../../../shared/api/position-cell';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { applyServerMessage } from '../../../shared/telemetry/bridge';
import { VatsimIndicator } from '..';
import { sectionRoutes } from '../../../test-utils/section-routes';
import {
  applyAtcAssignment,
  atcAssignment,
  clearanceChecks,
  clearedAltitudeFt,
  EMPTY_CLEARANCE,
  NO_ASSIGNMENT,
} from '../models/clearance';
import {
  comFrequency,
  connectedFor,
  cruiseLevel,
  formatDistanceNm,
  hhmm,
  relevantAirports,
  sessionSummary,
  squawkCheck,
  tunedOn,
} from '../models/network-view';
import { useClearanceStore } from '../state/clearance-store';
import { CID, MEMBER, METARS, NOW, STATIONS, STATUS, systemsWithRadios } from './fixtures';

describe('network view models', () => {
  it('turns published frequencies into COM kHz the A320 can tune', () => {
    expect(comFrequency('121.805')).toBe(121_805);
    expect(comFrequency('118.005')).toBe(118_005);
    expect(comFrequency('199.998')).toBeNull();
    expect(comFrequency('n/a')).toBeNull();
    expect(tunedOn('118.650', { active: 118_650, standby: 121_800 })).toBe('active');
    expect(tunedOn('121.800', { active: 118_650, standby: 121_800 })).toBe('standby');
    expect(tunedOn('121.805', { active: 118_650, standby: 121_800 })).toBeNull();
    expect(tunedOn('121.805', null)).toBeNull();
  });

  it('formats times, distances and filed levels', () => {
    expect(connectedFor(0, 25 * 60_000)).toBe('25 min');
    expect(connectedFor(0, 65 * 60_000)).toBe('1 h 05');
    expect(hhmm('105')).toBe('01:05');
    expect(hhmm('1800')).toBe('18:00');
    expect(hhmm(null)).toBeNull();
    expect(hhmm('soon')).toBe('soon');
    expect(formatDistanceNm(4.26)).toBe('4.3 NM');
    expect(formatDistanceNm(18.4)).toBe('18 NM');
    expect(formatDistanceNm(null)).toBeNull();
    expect(cruiseLevel('35000')).toBe('FL350');
    expect(cruiseLevel('4500')).toBe('4500 ft');
    expect(cruiseLevel('FL370')).toBe('FL370');
    expect(cruiseLevel(null)).toBeNull();
  });

  it('checks the assigned squawk against the aircraft, then what the network sees', () => {
    expect(squawkCheck('4721', '4721', '2000')).toEqual({
      assigned: '4721',
      set: '4721',
      status: 'match',
    });
    expect(squawkCheck('4721', null, '2000')).toMatchObject({ set: '2000', status: 'mismatch' });
    expect(squawkCheck(null, '2000', null).status).toBe('unassigned');
  });

  it('summarises the session for each status', () => {
    expect(sessionSummary(MEMBER)).toMatchObject({
      label: 'Connected',
      callsign: 'AFR1234',
      tone: 'normal',
    });
    expect(sessionSummary({ ...MEMBER, status: 'offline', pilot: null })).toMatchObject({
      tone: 'neutral',
      callsign: null,
    });
    const plan = MEMBER.pilot?.flightPlan ?? null;
    if (!plan) throw new Error('fixture');
    expect(
      sessionSummary({
        ...MEMBER,
        status: 'prefiled',
        pilot: null,
        prefile: { callsign: 'AFR1235', flightPlan: plan },
      }),
    ).toMatchObject({ tone: 'advisory', callsign: 'AFR1235', flightPlan: plan });
    expect(
      sessionSummary({
        ...MEMBER,
        status: 'controlling',
        pilot: null,
        controller: {
          callsign: 'LFPG_TWR',
          facility: 'TWR',
          frequency: '118.650',
          rating: 'S2',
          info: [],
          logonAt: 0,
        },
      }),
    ).toMatchObject({ label: 'Controlling', callsign: 'LFPG_TWR' });
  });

  it('lists the flight airports: the active plan first, the filed plan filling the gaps', () => {
    expect(
      relevantAirports(
        { departure: 'LFPG', arrival: 'LFMN', alternate: null },
        { departure: 'LFPO', arrival: 'EGLL', alternate: 'EGKK' },
      ),
    ).toEqual([
      { icao: 'LFPG', roles: ['DEP'] },
      { icao: 'LFMN', roles: ['ARR'] },
      { icao: 'EGKK', roles: ['ALTN'] },
    ]);
    expect(relevantAirports({ departure: 'LFPG', arrival: 'LFPG', alternate: null }, null)).toEqual(
      [{ icao: 'LFPG', roles: ['DEP', 'ARR'] }],
    );
    expect(relevantAirports(null, null)).toEqual([]);
  });

  it('keys network queries by a ~10 km cell', () => {
    expect(positionCell({ lat: 49.0097, lon: 2.5479 })).toBe('49.0,2.5');
    expect(cellCentre({ lat: 49.0497, lon: 2.5479 })).toEqual({ lat: 49, lon: 2.5 });
  });
});

describe('ATC assistant checks', () => {
  it('reads cleared altitudes in feet, flight levels and A-levels', () => {
    expect(clearedAltitudeFt('5000')).toBe(5000);
    expect(clearedAltitudeFt('5 000 ft')).toBe(5000);
    expect(clearedAltitudeFt('FL70')).toBe(7000);
    expect(clearedAltitudeFt('a050')).toBe(5000);
    expect(clearedAltitudeFt('climb')).toBeNull();
  });

  it('compares squawk, FCU altitude and COM1 with the clearance', () => {
    const clearance = {
      ...EMPTY_CLEARANCE,
      squawk: '4721',
      initialAltitude: 'FL70',
      departureFrequency: '133.375',
    };
    const checks = clearanceChecks(clearance, {
      transponder: '2000',
      fcuAltitudeFt: 7000,
      com1: { active: 118_650, standby: 133_375 },
    });
    expect(checks.map((c) => [c.id, c.status, c.actual])).toEqual([
      ['squawk', 'mismatch', '2000'],
      ['altitude', 'ok', '7000 ft'],
      ['frequency', 'ok', 'standby'],
    ]);
    const unknown = clearanceChecks(clearance, {
      transponder: null,
      fcuAltitudeFt: null,
      com1: null,
    });
    expect(unknown.map((c) => c.status)).toEqual(['unknown', 'unknown', 'unknown']);
    expect(
      clearanceChecks(EMPTY_CLEARANCE, { transponder: '2000', fcuAltitudeFt: 5000, com1: null }),
    ).toEqual([]);
    const elsewhere = clearanceChecks(
      { ...EMPTY_CLEARANCE, departureFrequency: '133.375' },
      { transponder: null, fcuAltitudeFt: null, com1: { active: 118_650, standby: 121_800 } },
    );
    expect(elsewhere[0]).toMatchObject({ status: 'mismatch', actual: '118.650 / 121.800' });
  });
});

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
let fetchMock: ReturnType<typeof vi.fn<Fetch>>;
let member = MEMBER;
const posted: unknown[] = [];

function renderAt(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(queryKeys.flightPlan(), null);
  queryClient.setQueryData(queryKeys.systems(), systemsWithRadios('2000'));
  queryClient.setQueryData(queryKeys.aircraftState(), null);
  render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <VatsimIndicator />
        <Routes>{sectionRoutes()}</Routes>
      </MemoryRouter>
    </AppProviders>,
  );
  return queryClient;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  usePreferencesStore.setState({ theme: { kind: 'preset', id: 'dark' }, vatsimCid: String(CID) });
  useClearanceStore.setState({ clearance: EMPTY_CLEARANCE, lastAssignment: NO_ASSIGNMENT });
  member = MEMBER;
  posted.length = 0;
  fetchMock = vi.fn<Fetch>((url, init) => {
    if (url === '/api/v1/network') return Promise.resolve(Response.json(STATUS));
    if (url.startsWith('/api/v1/network/members/')) return Promise.resolve(Response.json(member));
    if (url.startsWith('/api/v1/network/controllers'))
      return Promise.resolve(Response.json(STATIONS));
    if (url.startsWith('/api/v1/weather/metar')) return Promise.resolve(Response.json(METARS));
    if (url === '/api/v1/commands' && init?.method === 'POST') {
      posted.push(typeof init.body === 'string' ? JSON.parse(init.body) : null);
      return Promise.resolve(
        Response.json({ commandId: 'c1', status: 'pending' }, { status: 202 }),
      );
    }
    if (url === '/api/v1/commands')
      return Promise.resolve(
        Response.json({
          recent: [],
          latency: { samples: 0, p50Ms: null, p95Ms: null, maxMs: null },
        }),
      );
    return Promise.reject(new TypeError(`no network in tests: ${url}`));
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('ATC assignment autofill', () => {
  const assigned = { squawk: '4721', clearedTo: 'EGLL' };

  it('reads an assignment only once ATC has given a squawk', () => {
    expect(atcAssignment(null)).toEqual(NO_ASSIGNMENT);
    expect(atcAssignment({ assignedSquawk: null, arrival: 'EGLL' })).toEqual(NO_ASSIGNMENT);
    expect(atcAssignment({ assignedSquawk: '4721', arrival: 'EGLL' })).toEqual(assigned);
  });

  it('fills empty fields and follows a new assignment, never a code the pilot typed', () => {
    const filled = applyAtcAssignment(EMPTY_CLEARANCE, NO_ASSIGNMENT, assigned);
    expect(filled).toMatchObject(assigned);
    const reassigned = { squawk: '5012', clearedTo: 'EGLL' };
    expect(applyAtcAssignment(filled, assigned, reassigned)).toMatchObject(reassigned);
    const typed = { ...EMPTY_CLEARANCE, squawk: '6230' };
    expect(applyAtcAssignment(typed, NO_ASSIGNMENT, assigned)).toMatchObject({
      squawk: '6230',
      clearedTo: 'EGLL',
    });
    // The same assignment again, or none, changes nothing.
    expect(applyAtcAssignment(EMPTY_CLEARANCE, assigned, assigned)).toEqual(EMPTY_CLEARANCE);
    expect(applyAtcAssignment(filled, assigned, NO_ASSIGNMENT)).toEqual(filled);
  });
});

describe('Online workspace', () => {
  it('sends you to Settings for the CID, then follows the connection', async () => {
    usePreferencesStore.setState({ vatsimCid: '' });
    renderAt('/online');
    expect(screen.queryByRole('textbox', { name: /VATSIM CID/ })).toBeNull();
    const setLink = screen.getByRole('link', { name: 'Set your CID in Settings' });
    expect(setLink.getAttribute('href')).toBe('/settings/preferences');
    cleanup();
    renderAt('/settings/preferences');
    fireEvent.click(screen.getByRole('button', { name: 'Pilot identity' }));
    const input = screen.getByRole('textbox', { name: /VATSIM CID/ });
    fireEvent.change(input, { target: { value: '10a00001' } });
    expect((input as HTMLInputElement).value).toBe('1000001');
    fireEvent.click(screen.getByRole('button', { name: 'Save CID' }));
    expect(usePreferencesStore.getState().vatsimCid).toBe('1000001');
    cleanup();
    renderAt('/online');
    const card = await screen.findByRole('article', { name: 'Your VATSIM connection' });
    expect(within(card).getByText('AFR1234')).toBeTruthy();
    expect(within(card).getByText('Connected')).toBeTruthy();
    expect(within(card).getByText('25 min · MOCK')).toBeTruthy();
    // The aircraft shows 2000: the assigned 4721 is not set.
    expect(within(card).getByText('Squawk 4721 assigned, transponder shows 2000')).toBeTruthy();
    const plan = screen.getByRole('article', { name: 'Filed flight plan' });
    expect(within(plan).getByText('LFPG → EGLL')).toBeTruthy();
    expect(within(plan).getByText('FL350 · TAS 450 kt')).toBeTruthy();
    // The status strip names the callsign.
    expect(screen.getByRole('link', { name: /VATSIM AFR1234/ })).toBeTruthy();
  });

  it('points to Settings to change the CID, where it can be forgotten', async () => {
    renderAt('/online/pilot');
    const link = await screen.findByRole('link', { name: 'Change in Settings' });
    expect(link.getAttribute('href')).toBe('/settings/preferences');
    cleanup();
    renderAt('/settings/preferences');
    fireEvent.click(screen.getByRole('button', { name: 'Pilot identity' }));
    fireEvent.click(screen.getByRole('button', { name: 'Forget CID' }));
    expect(usePreferencesStore.getState().vatsimCid).toBe('');
    expect(screen.queryByRole('link', { name: /VATSIM/ })).toBeNull();
  });

  it('refetches the connection when the network publishes a new picture', async () => {
    const queryClient = renderAt('/online/pilot');
    await screen.findByText('Connected');
    member = { ...MEMBER, status: 'offline', pilot: null };
    act(() => {
      applyServerMessage(queryClient, {
        v: 1,
        kind: 'event',
        channel: 'network',
        seq: 1,
        at: new Date(NOW).toISOString(),
        payload: { ...STATUS, updatedAt: NOW + 15_000 },
      });
    });
    expect(await screen.findByText('Not connected')).toBeTruthy();
    expect(queryClient.getQueryData(queryKeys.networkStatus())).toMatchObject({
      updatedAt: NOW + 15_000,
    });
    expect(screen.getByRole('link', { name: /VATSIM OFF/ })).toBeTruthy();
  });

  it('lists the flight airports first, then nearby ATC, and tunes COM1 standby', async () => {
    renderAt('/online/controllers');
    const lfpg = await screen.findByRole('article', { name: 'ATC at LFPG' });
    expect(within(lfpg).getByText('DEP')).toBeTruthy();
    // TWR is already the active frequency; GND can be set in standby.
    expect(within(lfpg).getByText('ACTIVE')).toBeTruthy();
    fireEvent.click(
      within(lfpg).getByRole('button', { name: 'Set LFPG_GND 121.805 in COM1 standby' }),
    );
    await waitFor(() => {
      expect(posted).toEqual([
        {
          command: { type: 'radio.setStandby', radio: 'com1', frequency: 121_805 },
          guardConfirmed: false,
        },
      ]);
    });
    expect(screen.getByRole('article', { name: 'ATC at EGLL' })).toBeTruthy();
    expect(screen.getByRole('article', { name: 'ATC at LFPO' })).toBeTruthy();
    const enroute = screen.getByRole('region', { name: 'En-route control' });
    expect(within(enroute).getByText(/OVERHEAD · Paris/)).toBeTruthy();
  });

  it('filters the ATC list by station type and by search text', async () => {
    renderAt('/online/controllers');
    await screen.findByRole('article', { name: 'ATC at LFPG' });
    fireEvent.click(screen.getByRole('button', { name: 'Ground' }));
    const lfpg = screen.getByRole('article', { name: 'ATC at LFPG' });
    expect(within(lfpg).getByText('LFPG_GND')).toBeTruthy();
    expect(within(lfpg).queryByText('LFPG_TWR')).toBeNull();
    expect(screen.queryByRole('article', { name: 'ATC at LFPO' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'En-route control' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    fireEvent.change(screen.getByRole('searchbox', { name: /Search ATC/ }), {
      target: { value: 'orly' },
    });
    expect(screen.getByRole('article', { name: 'ATC at LFPO' })).toBeTruthy();
    expect(screen.queryByRole('article', { name: 'ATC at LFPG' })).toBeNull();
    expect(screen.getByText('No sector matches.')).toBeTruthy();
  });

  it('shows the ATIS letter beside the live METAR', async () => {
    renderAt('/online/atis');
    const lfpg = await screen.findByRole('region', { name: 'ATIS and METAR LFPG' });
    expect(within(lfpg).getByLabelText('Information K')).toBeTruthy();
    expect(await within(lfpg).findByText('260° 8 kt')).toBeTruthy();
    const egll = screen.getByRole('region', { name: 'ATIS and METAR EGLL' });
    expect(within(egll).getByText('No ATIS online.')).toBeTruthy();
  });

  it('fills the squawk and destination when ATC assigns them, whichever page is open', async () => {
    member = {
      ...MEMBER,
      pilot: MEMBER.pilot && {
        ...MEMBER.pilot,
        flightPlan: MEMBER.pilot.flightPlan && {
          ...MEMBER.pilot.flightPlan,
          assignedSquawk: null,
        },
      },
    };
    const queryClient = renderAt('/online/pilot');
    await screen.findByText('Connected');
    expect(useClearanceStore.getState().clearance).toEqual(EMPTY_CLEARANCE);
    member = MEMBER;
    act(() => {
      applyServerMessage(queryClient, {
        v: 1,
        kind: 'event',
        channel: 'network',
        seq: 1,
        at: new Date(NOW).toISOString(),
        payload: { ...STATUS, updatedAt: NOW + 15_000 },
      });
    });
    await waitFor(() => {
      expect(useClearanceStore.getState().clearance).toMatchObject({
        squawk: '4721',
        clearedTo: 'EGLL',
      });
    });
    cleanup();
    renderAt('/online/atc-assistant');
    expect(await screen.findAllByText('Assigned by ATC')).toHaveLength(2);
    // Cleared by the pilot: the same assignment does not come back.
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(useClearanceStore.getState().clearance).toEqual(EMPTY_CLEARANCE);
    expect(screen.queryByText('Assigned by ATC')).toBeNull();
  });

  it('checks the copied clearance against the aircraft', async () => {
    renderAt('/online/atc-assistant');
    fireEvent.click(await screen.findByRole('button', { name: 'Fill from filed plan' }));
    expect(useClearanceStore.getState().clearance).toMatchObject({
      clearedTo: 'EGLL',
      sid: 'OPALE1A',
      squawk: '4721',
    });
    const checks = screen.getByRole('region', { name: 'Clearance checks' });
    expect(within(checks).getByText('Transponder: 4721, aircraft shows 2000')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Departure' }), {
      target: { value: '122.800' },
    });
    expect(within(checks).getByText('Departure frequency on COM1: 122.800 set')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(useClearanceStore.getState().clearance).toEqual(EMPTY_CLEARANCE);
  });

  it('marks what came from the filed plan and checks the runway against the ATIS', async () => {
    renderAt('/online/atc-assistant');
    fireEvent.click(await screen.findByRole('button', { name: 'Fill from filed plan' }));
    expect(screen.getByText('From filed plan, confirm with ATC')).toBeTruthy();
    const checks = screen.getByRole('region', { name: 'Clearance checks' });
    expect(within(checks).getByText('FMS SID: OPALE1A, aircraft not read back')).toBeTruthy();
    // ATC clears another SID and runway: typed over, no longer marked as filed.
    fireEvent.change(screen.getByRole('textbox', { name: 'SID' }), {
      target: { value: 'opale1b' },
    });
    expect(screen.queryByText('From filed plan, confirm with ATC')).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'Runway' }), {
      target: { value: '26l' },
    });
    expect(
      await within(checks).findByText('ATIS K departure runway: 26L, ATIS gives 26R 27L'),
    ).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Runway' }), {
      target: { value: '27L' },
    });
    expect(within(checks).getByText('ATIS K departure runway: 27L in use')).toBeTruthy();
  });

  it('warns when the network data is old or unavailable', async () => {
    fetchMock.mockImplementation((url) =>
      url === '/api/v1/network'
        ? Promise.resolve(
            Response.json({
              ...STATUS,
              state: 'stale',
              updatedAt: NOW - 5 * 60_000,
              error: 'timeout',
            }),
          )
        : url.startsWith('/api/v1/network/members/')
          ? Promise.resolve(
              Response.json(
                {
                  type: 'x',
                  title: 'Network data unavailable',
                  status: 503,
                  code: 'NETWORK_UNAVAILABLE',
                  detail: 'VATSIM unreachable',
                },
                { status: 503 },
              ),
            )
          : Promise.reject(new TypeError('offline')),
    );
    renderAt('/online/pilot');
    expect(await screen.findByText(/VATSIM data is old \(5 min\): timeout/)).toBeTruthy();
    expect(await screen.findByText('VATSIM unreachable')).toBeTruthy();
  });
});

describe('stored preferences', () => {
  it('keeps the CID and the extra METAR stations across a reload, rejecting bad values', async () => {
    const stored = (state: Record<string, unknown>) => {
      localStorage.setItem('rc.preferences', JSON.stringify({ state, version: 2 }));
    };
    stored({ vatsimCid: '1000001', weatherStations: ['LFPO', 42] });
    await usePreferencesStore.persist.rehydrate();
    expect(usePreferencesStore.getState()).toMatchObject({
      vatsimCid: '1000001',
      weatherStations: ['LFPO'],
    });
    usePreferencesStore.setState({ vatsimCid: '', weatherStations: [] });
    stored({ vatsimCid: 'abc', weatherStations: 'LFPO' });
    await usePreferencesStore.persist.rehydrate();
    expect(usePreferencesStore.getState()).toMatchObject({ vatsimCid: '', weatherStations: [] });
    localStorage.removeItem('rc.preferences');
  });
});
