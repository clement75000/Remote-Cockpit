import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { MemoryRouter, Routes } from 'react-router';
import type { AirportDto, FlightPlanDto, MetarDto, MetarResponse } from '@remote-cockpit/shared';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { sectionRoutes } from '../../../test-utils/section-routes';
import { useLoadsheetStore } from '../../weight-balance/state/loadsheet-store';
import {
  DEFAULT_LANDING_DRAFT,
  DEFAULT_TAKEOFF_DRAFT,
  parseNumber,
  roundTo,
} from '../models/performance-draft';
import {
  formatMeters,
  formatSigned,
  formatWind,
  inputsLine,
  landingComputation,
  takeoffComputation,
} from '../models/performance-view';
import {
  conditionFromMetar,
  prefillFromFlight,
  runwayEndOf,
  type FlightEnd,
} from '../models/prefill';
import { parseStored, usePerformanceStore } from '../state/performance-store';

const AIRPORT: AirportDto = {
  icao: 'LFPG',
  iata: 'CDG',
  name: 'Paris Charles de Gaulle',
  reference: { lat: 49.0097, lon: 2.5479 },
  elevationFt: 392,
  runways: [
    {
      id: 'r1',
      name: '09R/27L',
      ends: [
        { designator: '09R', threshold: { lat: 49.02, lon: 2.51 }, headingTrue: 87.6 },
        { designator: '27L', threshold: { lat: 49.02, lon: 2.56 }, headingTrue: 267.6 },
      ],
      centerline: [],
      widthM: 45,
      lengthM: 4_200.4,
      surface: 'asphalt',
    },
  ],
  taxiways: [],
  areas: [],
  stands: [],
  holdingPoints: [],
  hotspots: [],
  source: { provider: 'test', attribution: 'test', fetchedAt: 1 },
  quality: { unnamedTaxiways: 0, taxiGraphComponents: 1, largestComponentShare: 1, warnings: [] },
};

const METAR: MetarDto = {
  station: 'LFPG',
  raw: 'LFPG 220830Z 25012G24KT 9999 -RA BKN012 08/06 Q1009',
  observedAt: 1,
  automated: false,
  wind: { directionDeg: 250, speedKt: 12, gustKt: 24, variableFromDeg: null, variableToDeg: null },
  visibility: { meters: 9_999, orMore: true },
  cavok: false,
  weather: ['-RA'],
  clouds: [],
  temperatureC: 8,
  dewpointC: 6,
  qnhHpa: 1009,
  altimeterInHg: null,
  ceilingFt: 1_200,
  flightCategory: 'MVFR',
  trend: null,
};

const DEPARTURE: FlightEnd = {
  icao: 'LFPG',
  runway: '27L',
  elevationFt: 392,
  airport: AIRPORT,
  metar: METAR,
  weightKg: 71_234,
  weightSource: 'W&B loadsheet TOW',
};

describe('performance models', () => {
  it('parses negative and decimal entries, and rounds steps', () => {
    expect(parseNumber('-5', 0)).toBe(-5);
    expect(parseNumber(' 0,5 ', 1)).toBe(0.5);
    expect(parseNumber('-', 0)).toBeNull();
    expect(parseNumber('1.5', 0)).toBeNull();
    expect(parseNumber('abc', 1)).toBeNull();
    expect(roundTo(0.1 + 0.2, 1)).toBe(0.3);
  });

  it('finds the planned runway end whatever its spelling', () => {
    expect(runwayEndOf(AIRPORT, 'RW27L')).toEqual({ lengthM: 4_200, headingTrue: 268 });
    expect(runwayEndOf(AIRPORT, '9R')).toEqual({ lengthM: 4_200, headingTrue: 88 });
    expect(runwayEndOf(AIRPORT, '26R')).toBeNull();
  });

  it('suggests a runway condition from the present weather', () => {
    expect(conditionFromMetar(METAR)).toBe(5);
    expect(conditionFromMetar({ ...METAR, weather: ['SN'] })).toBe(3);
    expect(conditionFromMetar({ ...METAR, weather: [] })).toBeNull();
  });

  it('prefills from the flight and lists what came from where', () => {
    const { draft, sources } = prefillFromFlight(DEFAULT_TAKEOFF_DRAFT, DEPARTURE);
    expect(draft).toMatchObject({
      place: 'LFPG 27L',
      lengthM: 4_200,
      headingTrue: 268,
      elevationFt: 392,
      windDirectionTrue: 250,
      // The steady wind, not the gust.
      windSpeedKt: 12,
      oatC: 8,
      qnhHpa: 1009,
      condition: 5,
      weightKg: 71_200,
      conf: '1+F',
    });
    expect(sources).toHaveLength(4);
    expect(sources.at(-1)).toBe('Weight: W&B loadsheet TOW');

    // Variable wind is taken as a tailwind; nothing known, nothing filled.
    const variable = prefillFromFlight(DEFAULT_TAKEOFF_DRAFT, {
      ...DEPARTURE,
      metar: { ...METAR, wind: { ...METAR.wind!, directionDeg: null } },
    });
    expect(variable.draft.windDirectionTrue).toBe(88);
    const bare = prefillFromFlight(DEFAULT_LANDING_DRAFT, {
      icao: 'EGLL',
      runway: null,
      elevationFt: null,
      airport: null,
      metar: null,
      weightKg: null,
      weightSource: null,
    });
    expect(bare.draft).toEqual({ ...DEFAULT_LANDING_DRAFT, place: 'EGLL' });
    expect(bare.sources).toEqual([]);
  });

  it('computes locally, and refuses out-of-range entries instead of guessing', () => {
    const takeoff = takeoffComputation(DEFAULT_TAKEOFF_DRAFT, 'FBW_A32NX');
    expect(takeoff.kind).toBe('result');
    if (takeoff.kind === 'result') expect(takeoff.result.thrust).toBe('FLEX');
    expect(takeoffComputation(DEFAULT_TAKEOFF_DRAFT, 'PMDG_737')).toEqual({ kind: 'noData' });
    expect(
      takeoffComputation({ ...DEFAULT_TAKEOFF_DRAFT, lengthM: 50, qnhHpa: 2000 }, 'FBW_A32NX'),
    ).toEqual({
      kind: 'invalid',
      message: 'Check the runway length (300-7000 m), QNH (900-1080 hPa).',
    });
    const landing = landingComputation(DEFAULT_LANDING_DRAFT, 'FBW_A32NX');
    expect(landing.kind === 'result' && landing.result.table.length).toBe(6);
    expect(landingComputation({ ...DEFAULT_LANDING_DRAFT, weightKg: 5 }, 'FBW_A32NX').kind).toBe(
      'invalid',
    );
  });

  it('formats winds, distances and the inputs line', () => {
    expect(formatWind(-3, 0)).toBe('TW 3 kt · XW 0 kt');
    expect(formatWind(12, -5)).toBe('HW 12 kt · XW 5 kt L');
    expect(formatMeters(99_999)).toBe('—');
    expect(formatSigned(-12.4, 'm')).toBe('−12 m');
    expect(formatSigned(0, 'm')).toBe('0 m');
    expect(inputsLine({ ...DEFAULT_TAKEOFF_DRAFT, place: 'LFPG 27L' })).toMatch(
      /^LFPG 27L · 3000 m · HDG 90°T/,
    );
  });

  it('restores stored drafts and drops corrupted ones', () => {
    const stored = parseStored({
      takeoff: { ...DEFAULT_TAKEOFF_DRAFT, weightKg: 66_000 },
      landing: { ...DEFAULT_LANDING_DRAFT, braking: 'HARD' },
      takeoffSources: ['METAR'],
      landingSources: ['x'],
    });
    expect(stored.takeoff.weightKg).toBe(66_000);
    expect(stored.takeoffSources).toEqual(['METAR']);
    expect(stored.landing).toEqual(DEFAULT_LANDING_DRAFT);
    expect(stored.landingSources).toEqual([]);
    expect(parseStored('garbage').takeoff).toEqual(DEFAULT_TAKEOFF_DRAFT);
  });
});

function renderAt(
  path: string,
  options: { readonly plan?: boolean; readonly aircraftCg?: number } = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(queryKeys.aircraftIdentity(), {
    typeId: 'FBW_A32NX',
    title: 'FlyByWire A320neo (LEAP) [MOCK]',
    capabilities: ['flightControls'],
  });
  queryClient.setQueryData(
    queryKeys.aircraftLoad(),
    options.aircraftCg === undefined
      ? null
      : {
          sampledAt: 1,
          passengers: [0, 0, 0, 0],
          passengerMass: 84,
          cargo: [0, 0, 0, 0],
          fuel: 8_000,
          grossWeight: 62_000,
          zeroFuelWeight: 54_000,
          zeroFuelCg: 26,
          grossWeightCg: options.aircraftCg,
        },
  );
  const plan: Partial<FlightPlanDto> | null = options.plan
    ? {
        origin: {
          icao: 'LFPG',
          name: null,
          position: AIRPORT.reference,
          runway: '27L',
          runwayThreshold: null,
          elevationFt: 392,
        },
        destination: {
          icao: 'EGLL',
          name: null,
          position: { lat: 51.47, lon: -0.46 },
          runway: '27R',
          runwayThreshold: null,
          elevationFt: 83,
        },
      }
    : null;
  queryClient.setQueryData(queryKeys.flightPlan(), plan);
  queryClient.setQueryData(queryKeys.airport('LFPG'), { airport: AIRPORT, stale: false });
  const metars: MetarResponse = {
    reports: [{ station: 'LFPG', raw: METAR.raw, metar: METAR, fetchedAt: 1 }],
  };
  queryClient.setQueryData(queryKeys.metars(['LFPG']), metars);
  render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>{sectionRoutes()}</Routes>
      </MemoryRouter>
    </AppProviders>,
  );
}

beforeEach(() => {
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  usePreferencesStore.setState({ theme: { kind: 'preset', id: 'dark' } });
  usePerformanceStore.getState().resetTakeoff();
  usePerformanceStore.getState().resetLanding();
  useLoadsheetStore.setState({ draft: null });
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new TypeError('no network in tests'))),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Operations › Performance', () => {
  it('computes the takeoff as the pilot enters it, labelled for simulation use', () => {
    renderAt('/ops/performance');
    expect(screen.getByRole('link', { name: 'PERF' })).toBeDefined();
    expect(screen.getByRole('note').textContent).toBe('SIMULATION USE ONLY · ADVISORY');
    expect(screen.getByRole('status', { name: 'Takeoff possible' })).toBeDefined();
    const readouts = screen.getByRole('region', { name: /^TAKEOFF · CONF/ });
    expect(within(readouts).getByText('FLEX')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'TOW plus 100' }));
    expect(usePerformanceStore.getState().takeoff.weightKg).toBe(70_100);
    fireEvent.change(screen.getByLabelText('OAT'), { target: { value: '-' } });
    expect(usePerformanceStore.getState().takeoff.oatC).toBe(15);
    fireEvent.change(screen.getByLabelText('OAT'), { target: { value: '-12' } });
    expect(usePerformanceStore.getState().takeoff.oatC).toBe(-12);
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Takeoff flaps' })).getByRole('button', {
        name: '3',
      }),
    );
    expect(usePerformanceStore.getState().takeoff.conf).toBe('3');
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Packs' })).getByRole('button', { name: 'OFF' }),
    );
    expect(usePerformanceStore.getState().takeoff.packs).toBe(false);
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Anti-ice' })).getByRole('button', { name: 'ENG' }),
    );
    expect(usePerformanceStore.getState().takeoff.antiIce).toBe('engine');
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Runway condition code' })).getByRole('button', {
        name: '3 MEDIUM',
      }),
    );
    expect(usePerformanceStore.getState().takeoff.condition).toBe(3);
    expect(screen.getByText(/FLEX is not allowed on a contaminated runway/)).toBeDefined();

    act(() => {
      usePerformanceStore
        .getState()
        .setTakeoff({ ...DEFAULT_TAKEOFF_DRAFT, weightKg: 79_000, lengthM: 1_500 });
    });
    expect(screen.getByRole('status', { name: 'Takeoff not possible' })).toBeDefined();
    expect(screen.getByText(/^Runway too short/)).toBeDefined();
    expect(screen.getByText('LIMIT TOW')).toBeDefined();
    act(() => {
      usePerformanceStore.getState().setTakeoff({ ...DEFAULT_TAKEOFF_DRAFT, lengthM: 50 });
    });
    expect(screen.getByText(/^Check the runway length/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'RESET' }));
    expect(usePerformanceStore.getState().takeoff).toEqual(DEFAULT_TAKEOFF_DRAFT);
  });

  it('gives FLAPS/THS for the selected flaps and the aircraft CG', () => {
    renderAt('/ops/performance/takeoff', { aircraftCg: 25 });
    const card = screen.getByRole('region', { name: /^TAKEOFF · CONF/ });
    expect(within(card).getByText('1/UP1.6')).toBeDefined();
    expect(within(card).getByText('THS for CG 25.0 % MAC (aircraft CG)')).toBeDefined();
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Takeoff flaps' })).getByRole('button', {
        name: '2',
      }),
    );
    expect(within(card).getByText('2/UP1.6')).toBeDefined();
  });

  it('sets the FLAPS lever and the pitch trim to FLAPS/THS', async () => {
    renderAt('/ops/performance/takeoff', { aircraftCg: 25 });
    fireEvent.click(screen.getByRole('button', { name: 'SET FLAPS/THS' }));
    const posted = () =>
      vi
        .mocked(fetch)
        .mock.calls.filter(([url, init]) => url === '/api/v1/commands' && init?.method === 'POST')
        .map(([, init]) =>
          typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : null,
        );
    await waitFor(() => {
      expect(posted()).toHaveLength(2);
    });
    const sent = posted();
    expect(sent).toEqual([
      expect.objectContaining({ command: { type: 'flaps.set', position: '1' } }),
      expect.objectContaining({ command: { type: 'trim.pitch', angle: 1.6 } }),
    ]);
  });

  it('leaves the THS blank without a CG, and nothing to set', () => {
    renderAt('/ops/performance/takeoff');
    expect(screen.getAllByText('1/---').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'SET FLAPS/THS' })).toHaveProperty('disabled', true);
  });

  it('prefills the takeoff from the flight', () => {
    renderAt('/ops/performance/takeoff', { plan: true });
    fireEvent.click(screen.getByRole('button', { name: 'FROM FLIGHT LFPG' }));
    expect(usePerformanceStore.getState().takeoff).toMatchObject({
      place: 'LFPG 27L',
      lengthM: 4_200,
      oatC: 8,
    });
    expect(
      within(screen.getByRole('list', { name: 'Prefilled from' })).getAllByRole('listitem'),
    ).toHaveLength(3);
    expect(screen.getByRole('heading', { name: 'TAKEOFF ENTRIES · LFPG 27L' })).toBeDefined();
  });

  it('shows the landing distances for every flap and braking', () => {
    renderAt('/ops/performance/landing', { plan: true });
    expect(screen.getByRole('status', { name: 'Landing within the runway' })).toBeDefined();
    const table = screen.getByRole('table', { name: /^LANDING DISTANCE REQUIRED/ });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getByRole('cell', { current: true }).textContent).toMatch(/m OK$/);
    expect(screen.getByRole('button', { name: 'FROM FLIGHT EGLL' })).toBeDefined();

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Braking' })).getByRole('button', { name: 'LO' }),
    );
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Landing flaps' })).getByRole('button', {
        name: '3',
      }),
    );
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Reversers' })).getByRole('button', { name: 'OFF' }),
    );
    expect(usePerformanceStore.getState().landing).toMatchObject({
      braking: 'LO',
      conf: '3',
      reversers: false,
    });
    act(() => {
      usePerformanceStore
        .getState()
        .setLanding({ ...DEFAULT_LANDING_DRAFT, braking: 'LO', lengthM: 1_700 });
    });
    expect(screen.getByRole('status', { name: 'Landing beyond the runway' })).toBeDefined();
    expect(screen.getByText(/fits\.$/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'RESET' }));
    expect(usePerformanceStore.getState().landing).toEqual(DEFAULT_LANDING_DRAFT);
  });
});
