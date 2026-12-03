import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { buildFlightPlan, type FlightPlan, type Ofp } from '@remote-cockpit/domain';
import type { MetarResponse } from '@remote-cockpit/shared';
import { MemoryRouter } from 'react-router';
import { AppProviders } from '../../../app/AppProviders';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { BriefingPage, OfpPage } from '..';
import {
  formatLevel,
  formatRunwayWind,
  formatTransition,
  THREAT_TONE,
  weatherLines,
} from '../models/briefing-view';
import {
  formatDuration,
  formatUtc,
  formatWindComponent,
  fuelRows,
  weightRows,
} from '../models/ofp-view';

const NOW = Date.UTC(2026, 10, 22, 12, 0);

const OFP: Ofp = {
  aircraftIcao: 'A20N',
  registration: 'F-HBNA',
  costIndex: 30,
  avgWindComponentKt: -12,
  airDistanceNm: 230,
  enrouteTimeMin: 55,
  scheduledOut: Date.UTC(2026, 10, 22, 13, 5),
  scheduledIn: null,
  fuel: {
    blockKg: 6000,
    taxiKg: 200,
    tripKg: 2800,
    contingencyKg: null,
    alternateKg: 900,
    finalReserveKg: 1100,
    extraKg: 0,
    minTakeoffKg: 4940,
    takeoffKg: 5800,
    landingKg: 3000,
  },
  weights: {
    zeroFuelKg: 65_000,
    maxZeroFuelKg: 64_300,
    takeoffKg: 70_800,
    maxTakeoffKg: 79_000,
    landingKg: null,
    maxLandingKg: null,
  },
  originTransition: { altitudeFt: 5000, levelFt: 7000 },
  destinationTransition: { altitudeFt: 6000, levelFt: null },
  originWeather: { metar: 'LFPG 221100Z 27010KT 9999 FEW030 15/08 Q1015', taf: 'TAF LFPG X' },
  destinationWeather: { metar: null, taf: null },
  alternateWeather: { metar: null, taf: null },
};

const airport = (icao: string, runway: string) => ({
  icao,
  name: null,
  position: { lat: 49, lon: 2 },
  runway,
  elevationFt: 300,
});

const plan = (ofp: Ofp | null): FlightPlan =>
  buildFlightPlan({
    id: 'p1',
    source: 'simbrief',
    importedAt: NOW,
    callsign: 'AFR1080',
    origin: airport('LFPG', '27L'),
    destination: { ...airport('EGLL', '27R'), position: { lat: 51.5, lon: -0.5 } },
    alternate: null,
    cruiseAltitudeFt: 35_000,
    route: 'OPAL5A OPALE UN859 BIG1E',
    approach: null,
    waypoints: [],
    ofp,
  });

const METARS: MetarResponse = {
  reports: [
    {
      station: 'EGLL',
      raw: 'EGLL 221150Z 09015KT 9999 OVC008 05/04 Q1002',
      fetchedAt: NOW,
      metar: {
        station: 'EGLL',
        raw: 'EGLL 221150Z 09015KT 9999 OVC008 05/04 Q1002',
        observedAt: NOW - 10 * 60_000,
        automated: false,
        wind: {
          directionDeg: 90,
          speedKt: 15,
          gustKt: null,
          variableFromDeg: null,
          variableToDeg: null,
        },
        visibility: { meters: 10_000, orMore: true },
        cavok: false,
        weather: [],
        clouds: [{ cover: 'OVC', baseFt: 800, convective: null }],
        temperatureC: 5,
        dewpointC: 4,
        qnhHpa: 1002,
        altimeterInHg: 29.59,
        ceilingFt: 800,
        flightCategory: 'IFR',
        trend: null,
      },
    },
  ],
};

let current: FlightPlan | null = null;

function renderPage(page: 'ofp' | 'brief') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <AppProviders queryClient={queryClient}>
        {page === 'ofp' ? <OfpPage /> : <BriefingPage />}
      </AppProviders>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  usePreferencesStore.setState({
    theme: { kind: 'preset', id: 'dark' },
    massUnit: 'kg',
    lengthUnit: 'm',
  });
  vi.stubGlobal(
    'fetch',
    vi.fn<(url: string) => Promise<Response>>((url) =>
      Promise.resolve(
        Response.json(url.startsWith('/api/v1/weather') ? METARS : { plan: current }),
      ),
    ),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  current = null;
});

describe('raw weather lines', () => {
  it('puts each TAF change group on its own line, PROB with its TEMPO', () => {
    expect(
      weatherLines(
        'EDDM 011700Z 0118/0224 12004KT 5000 BR OVC003 TEMPO 0118/0209 1000 BR OVC001 ' +
          'PROB40 TEMPO 0118/0209 0600 FZFG\nBECMG 0209/0212 SCT003 FM021200 VRB03KT 7000 NSC',
      ),
    ).toEqual([
      'EDDM 011700Z 0118/0224 12004KT 5000 BR OVC003',
      'TEMPO 0118/0209 1000 BR OVC001',
      'PROB40 TEMPO 0118/0209 0600 FZFG',
      'BECMG 0209/0212 SCT003',
      'FM021200 VRB03KT 7000 NSC',
    ]);
  });

  it('keeps a METAR on one line', () => {
    expect(weatherLines('  LFLL 012300Z 26008KT 9999 FEW030 Q1016 NOSIG ')).toEqual([
      'LFLL 012300Z 26008KT 9999 FEW030 Q1016 NOSIG',
    ]);
    expect(weatherLines('')).toEqual([]);
  });
});

describe('OFP display', () => {
  it('formats masses, durations, times and the wind component', () => {
    expect(formatDuration(125)).toBe('2:05');
    expect(formatDuration(null)).toBe('—');
    expect(formatUtc(Date.UTC(2026, 0, 1, 9, 5))).toBe('09:05Z');
    expect(formatUtc(null)).toBe('—');
    expect(formatWindComponent(-12)).toBe('12 kt headwind');
    expect(formatWindComponent(8)).toBe('8 kt tailwind');
    expect(formatWindComponent(0)).toBe('Nil');
    expect(formatWindComponent(null)).toBe('—');
  });

  it('lists the fuel and flags weights over the limit', () => {
    expect(fuelRows(OFP.fuel, 'kg').map((row) => row.label)).not.toContain('Contingency');
    expect(fuelRows(OFP.fuel, 'kg')[0]).toEqual({ label: 'Trip', value: '2 800 kg' });
    expect(weightRows(OFP.weights, 'kg').map((row) => [row.label, row.over])).toEqual([
      ['Zero fuel', true],
      ['Takeoff', false],
    ]);
    expect(fuelRows(OFP.fuel, 'lb')[0]).toEqual({ label: 'Trip', value: '6 173 lb' });
  });

  it('formats the briefing items', () => {
    expect(THREAT_TONE.advisory).toBe('neutral');
    expect(formatTransition({ altitudeFt: 5000, levelFt: 7000 })).toBe('TA 5000 ft · TL FL070');
    expect(formatTransition({ altitudeFt: null, levelFt: null })).toBeNull();
    expect(formatTransition(null)).toBeNull();
    expect(formatLevel(35_000)).toBe('FL350');
    expect(formatLevel(null)).toBeNull();
    const wind = {
      runway: '27',
      headingDeg: 270,
      headwindKt: -5,
      crosswindKt: 6,
      gustCrosswindKt: 9,
      from: 'left' as const,
      variable: false,
    };
    expect(formatRunwayWind(wind)).toBe('5 kt tail · 6 kt cross from the left (gusts 9)');
    expect(formatRunwayWind({ ...wind, headwindKt: 4, gustCrosswindKt: 6, from: null })).toBe(
      '4 kt head · 6 kt cross',
    );
    expect(formatRunwayWind({ ...wind, variable: true })).toBe('Variable: up to 9 kt crosswind');
    expect(formatRunwayWind(null)).toBeNull();
  });
});

describe('OFP page', () => {
  it('shows the flight, fuel, weights and planned weather', async () => {
    current = plan(OFP);
    renderPage('ofp');
    const flight = await screen.findByRole('article', { name: 'AFR1080 LFPG–EGLL' });
    expect(within(flight).getByText('A20N · F-HBNA')).toBeTruthy();
    expect(within(flight).getByText('13:05Z')).toBeTruthy();
    expect(within(flight).getByText('0:55')).toBeTruthy();
    const fuel = screen.getByRole('article', { name: 'Fuel' });
    expect(within(fuel).getByText('5 800 kg')).toBeTruthy();
    expect(screen.getByText('65 000 kg (over max)')).toBeTruthy();
    expect(screen.getByText('TAF LFPG X')).toBeTruthy();
    expect(screen.getByText('No METAR in the OFP')).toBeTruthy();

    // One switch converts every weight on the page, and is remembered.
    const unit = within(fuel).getByRole('group', { name: 'Weight unit' });
    fireEvent.click(within(unit).getByRole('button', { name: 'lb' }));
    expect(usePreferencesStore.getState().massUnit).toBe('lb');
    expect(within(fuel).getByText('12 787 lb')).toBeTruthy();
    expect(screen.getByText('143 300 lb (over max)')).toBeTruthy();
  });

  it('explains how to get an OFP', async () => {
    current = plan(null);
    renderPage('ofp');
    expect(await screen.findByText(/This plan has no OFP/)).toBeTruthy();
  });
});

describe('Briefing page', () => {
  it('briefs the departure from the OFP and the arrival from the live METAR', async () => {
    current = plan(OFP);
    renderPage('brief');
    const departure = await screen.findByRole('article', { name: 'Departure LFPG' });
    expect(within(departure).getByText('METAR from the OFP (may be old)')).toBeTruthy();
    expect(within(departure).getByText('No threat found in the weather')).toBeTruthy();
    expect(within(departure).getByText('10 kt head · 0 kt cross')).toBeTruthy();
    expect(within(departure).getByText('TA 5000 ft · TL FL070')).toBeTruthy();
    expect(within(departure).getByText('FL350')).toBeTruthy();

    const arrival = screen.getByRole('article', { name: 'Arrival EGLL' });
    expect(await within(arrival).findByText('Live METAR')).toBeTruthy();
    const threats = within(arrival).getByRole('list', { name: 'Threats, Arrival EGLL' });
    expect(within(threats).getByText('Tailwind 15 kt on 27R: above 10 kt')).toBeTruthy();
    expect(within(threats).getByText('IFR conditions')).toBeTruthy();
    expect(within(arrival).getByText('3 000 kg')).toBeTruthy();
    expect(within(arrival).getByText('91 m')).toBeTruthy();
    const length = within(arrival).getByRole('group', { name: 'Distance unit' });
    fireEvent.click(within(length).getByRole('button', { name: 'ft' }));
    expect(within(arrival).getByText('300 ft')).toBeTruthy();
  });

  it('asks for a flight plan', async () => {
    renderPage('brief');
    expect(await screen.findByText(/to get briefings/)).toBeTruthy();
  });
});
