import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { A320NEO_WEIGHT_BALANCE as A320 } from '@remote-cockpit/performance';
import type { AircraftIdentityDto, AircraftLoadDto, FlightPlanDto } from '@remote-cockpit/shared';
import { MemoryRouter } from 'react-router';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { WeightBalancePage } from '..';
import { envelopeChart } from '../models/envelope-chart';
import {
  aircraftLoadView,
  defaultDraft,
  draftFromPlannedLoad,
  formatKg,
  loadsheetCommand,
  loadsheetView,
  parseEntry,
  type LoadsheetDraft,
} from '../models/loadsheet-view';
import { parseDraft, useLoadsheetStore } from '../state/loadsheet-store';

const IDENTITY: NonNullable<AircraftIdentityDto> = {
  typeId: 'FBW_A32NX',
  title: 'FlyByWire A320neo (LEAP) [MOCK]',
  capabilities: ['boarding', 'engines'],
};

const TYPICAL: LoadsheetDraft = {
  passengers: 150,
  passengerMass: 84,
  baggageMass: 20,
  freightForward: 1_000,
  freightAft: 1_191,
  blockFuel: 9_800,
  taxiFuel: 200,
  tripFuel: 6_100,
};

const LOAD: NonNullable<AircraftLoadDto> = {
  sampledAt: 1,
  passengers: [31, 36, 42, 41],
  passengerMass: 84,
  cargo: [1_660, 1_420, 1_235, 876],
  fuel: 9_800,
  grossWeight: 70_091,
  zeroFuelWeight: 60_291,
  zeroFuelCg: 27.4,
  grossWeightCg: null,
};

const PLANNED: NonNullable<FlightPlanDto['plannedLoad']> = {
  passengers: 120,
  passengerMassKg: 82,
  baggageMassKg: 23,
  freightKg: 2_000,
  blockFuelKg: 8_000,
  taxiFuelKg: 200,
  tripFuelKg: 5_000,
};

describe('loadsheet view model', () => {
  it('computes the rows, limits and whether it can be sent', () => {
    const view = loadsheetView(A320, TYPICAL);
    expect(view.rows.map((r) => [r.label, r.weight, r.limit])).toEqual([
      ['ZFW', 60_291, 64_300],
      ['TOW', 69_891, 79_000],
      ['LW', 63_791, 67_400],
    ]);
    expect(view.sendable).toBe(true);
    const heavy = loadsheetView(A320, { ...TYPICAL, passengers: 174, freightAft: 5_000 });
    expect(heavy.sendable).toBe(false);
    expect(heavy.rows[0]?.overweight).toBe(true);
    expect(heavy.messages.some((m) => m.includes('MZFW'))).toBe(true);
  });

  it('makes the loadsheet command from the plan', () => {
    const view = loadsheetView(A320, TYPICAL);
    expect(loadsheetCommand(view.plan, TYPICAL)).toEqual({
      type: 'loading.loadsheet',
      passengers: [31, 36, 42, 41],
      passengerMass: 84,
      baggageMass: 20,
      cargo: view.plan.cargo,
      fuel: 9_800,
    });
  });

  it('prefills from the OFP, freight split by hold capacity', () => {
    const draft = draftFromPlannedLoad(A320, PLANNED);
    expect(draft).toMatchObject({ passengers: 120, passengerMass: 82, blockFuel: 8_000 });
    // FWD hold 3402 of 9435 kg.
    expect(draft.freightForward).toBe(721);
    expect(draft.freightForward + draft.freightAft).toBe(2_000);
  });

  it('compares the aircraft CG with the app computation', () => {
    const view = aircraftLoadView(A320, LOAD);
    expect(view).toMatchObject({ passengers: 150, cargo: 5_191, zeroFuelWeight: 60_291 });
    expect(view?.zeroFuelCg.aircraft).toBe(27.4);
    expect(view?.grossWeightCg.aircraft).toBeNull();
    expect(aircraftLoadView(A320, { ...LOAD, passengers: [1, 2] })).toBeNull();
  });

  it('parses entries and stored drafts, formats weights', () => {
    expect(parseEntry(' 9,800 ')).toBe(9_800);
    expect(parseEntry('12.6')).toBe(13);
    expect(parseEntry('-5')).toBeNull();
    expect(parseEntry('abc')).toBeNull();
    expect(parseDraft(TYPICAL)).toEqual(TYPICAL);
    expect(parseDraft({ ...TYPICAL, blockFuel: -1 })).toBeNull();
    expect(parseDraft('x')).toBeNull();
    expect(formatKg(62_120.4)).toBe('62 120');
    expect(defaultDraft(A320).passengerMass).toBe(84);
  });

  it('plots the envelopes and the load conditions', () => {
    const view = loadsheetView(A320, TYPICAL);
    const g = envelopeChart(A320, view.sheet, { weight: 70_091, cg: 28 });
    expect(g.envelopes.takeoff.startsWith('M')).toBe(true);
    expect(g.envelopes.takeoff.endsWith('Z')).toBe(true);
    expect(g.points.map((p) => p.label)).toEqual(['ZFW', 'TOW', 'LW']);
    expect(g.points.every((p) => !p.outside)).toBe(true);
    expect(g.xTicks.map((t) => t.label)).toContain('25');
    expect(g.yTicks.map((t) => t.label)).toContain('60');
    // Heavier is higher on the chart.
    const [zfw, tow] = g.points;
    expect((tow?.y ?? 0) < (zfw?.y ?? 0)).toBe(true);
    expect(g.aircraft).not.toBeNull();
  });

  it('draws at the measured size, never below its minimum', () => {
    const view = loadsheetView(A320, TYPICAL);
    const g = envelopeChart(A320, view.sheet, null, 'kg', { width: 512.4, height: 300 });
    expect([g.width, g.height]).toEqual([512, 300]);
    const tiny = envelopeChart(A320, view.sheet, null, 'kg', { width: 100, height: 50 });
    expect([tiny.width, tiny.height]).toEqual([260, 180]);
  });

  it('stacks labels of coinciding points above the axis', () => {
    // No fuel: ZFW, TOW and LW are one point, on the bottom of the chart.
    const view = loadsheetView(A320, defaultDraft(A320));
    const g = envelopeChart(A320, view.sheet, null);
    const [top = 0, middle = 0, bottom = 0] = g.points.map((p) => p.labelY).sort((a, b) => a - b);
    expect(middle - top).toBeGreaterThanOrEqual(18);
    expect(bottom - middle).toBeGreaterThanOrEqual(18);
    expect(bottom).toBeLessThanOrEqual(420 - 44 - 6);
  });
});

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
let fetchMock: ReturnType<typeof vi.fn<Fetch>>;
const bodyOf = (init: RequestInit | undefined): unknown =>
  typeof init?.body === 'string' ? JSON.parse(init.body) : null;

function renderPage(options: { readonly plannedLoad?: boolean } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(queryKeys.aircraftIdentity(), IDENTITY);
  queryClient.setQueryData(queryKeys.aircraftState(), {
    sampledAt: Date.now(),
    position: {
      lat: 49,
      lon: 2.5,
      altitudeMsl: 392,
      indicatedAltitude: 392,
      heading: 268,
      track: 268,
      groundSpeed: 0,
      indicatedAirspeed: 0,
      verticalSpeed: 0,
      onGround: true,
    },
  });
  queryClient.setQueryData(queryKeys.aircraftLoad(), LOAD);
  queryClient.setQueryData(queryKeys.systems(), null);
  queryClient.setQueryData(queryKeys.commandLog(), {
    recent: [],
    latency: { samples: 0, p50Ms: null, p95Ms: null, maxMs: null },
  });
  queryClient.setQueryData(
    queryKeys.flightPlan(),
    options.plannedLoad ? { plannedLoad: PLANNED } : null,
  );
  render(
    <MemoryRouter>
      <AppProviders queryClient={queryClient}>
        <WeightBalancePage />
      </AppProviders>
    </MemoryRouter>,
  );
  return queryClient;
}

beforeEach(() => {
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  usePreferencesStore.setState({
    theme: { kind: 'preset', id: 'dark' },
    massUnit: 'kg',
    confirmDestructive: true,
  });
  useLoadsheetStore.setState({ draft: null });
  fetchMock = vi.fn<Fetch>((url, init) =>
    url === '/api/v1/commands' && init?.method === 'POST'
      ? Promise.resolve(Response.json({ commandId: 'c1', status: 'pending' }, { status: 202 }))
      : Promise.reject(new TypeError('no network in tests')),
  );
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Operations › Weight & Balance', () => {
  it('computes the loadsheet as the pilot enters it', () => {
    renderPage();
    const pax = screen.getByLabelText('PAX');
    fireEvent.change(pax, { target: { value: '150' } });
    expect(useLoadsheetStore.getState().draft?.passengers).toBe(150);
    fireEvent.click(screen.getByRole('button', { name: 'PAX plus 1' }));
    expect(useLoadsheetStore.getState().draft?.passengers).toBe(151);
    fireEvent.click(screen.getByRole('button', { name: 'BLOCK FUEL plus 100' }));
    expect(useLoadsheetStore.getState().draft?.blockFuel).toBe(100);
    const table = screen.getByRole('table', { name: 'Loadsheet' });
    expect(within(table).getByRole('rowheader', { name: 'ZFW' })).toBeDefined();
    expect(screen.getByRole('img', { name: /CG envelope chart/ })).toBeDefined();
    // The aircraft's own CG beside the app's, in the AIRCRAFT table's ZFW row.
    const aircraft = within(screen.getByRole('table', { name: 'Aircraft load' }));
    const zfw = aircraft.getByRole('rowheader', { name: 'ZFW' }).closest('tr');
    expect(zfw?.textContent).toMatch(/27\.4/);
  });

  it('shows, types and steps weights in lb while the loadsheet stays in kg', () => {
    renderPage();
    const [load] = screen.getAllByRole('group', { name: 'Weight unit' });
    fireEvent.click(within(load!).getByRole('button', { name: 'lb' }));
    fireEvent.change(screen.getByLabelText('BLOCK FUEL'), { target: { value: '2205' } });
    expect(useLoadsheetStore.getState().draft?.blockFuel).toBe(1000);
    expect(screen.getByLabelText<HTMLInputElement>('BLOCK FUEL').value).toBe('2205');
    fireEvent.click(screen.getByRole('button', { name: 'BLOCK FUEL plus 100' }));
    expect(useLoadsheetStore.getState().draft?.blockFuel).toBe(1046);
    expect(
      within(screen.getByRole('table', { name: 'Loadsheet' })).getByRole('columnheader', {
        name: 'lb',
      }),
    ).toBeDefined();
  });

  it('prefills from the OFP and refuses to send a loadsheet beyond the limits', () => {
    renderPage({ plannedLoad: true });
    fireEvent.click(screen.getByRole('button', { name: 'FROM OFP' }));
    expect(useLoadsheetStore.getState().draft?.passengers).toBe(120);
    act(() => {
      useLoadsheetStore.setState({ draft: { ...TYPICAL, passengers: 174, freightAft: 5_000 } });
    });
    expect(screen.getByRole('button', { name: 'SEND TO AIRCRAFT' })).toHaveProperty(
      'disabled',
      true,
    );
    expect(screen.getAllByText(/exceeds MZFW/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'CLEAR' }));
    expect(useLoadsheetStore.getState().draft).toBeNull();
  });

  it('sends the loadsheet after the guard is lifted', async () => {
    renderPage();
    act(() => {
      useLoadsheetStore.setState({ draft: TYPICAL });
    });
    fireEvent.click(screen.getByRole('button', { name: 'SEND TO AIRCRAFT' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('SEND LOADSHEET')).toBeDefined();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(bodyOf(init)).toMatchObject({
      command: { type: 'loading.loadsheet', passengers: [31, 36, 42, 41], fuel: 9_800 },
      guardConfirmed: true,
    });
  });
});
