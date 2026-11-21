import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import type { MetarDto, MetarResponse } from '@remote-cockpit/shared';
import { AppProviders } from '../../../app/AppProviders';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { WeatherPage } from '..';
import {
  formatClouds,
  formatPressure,
  formatTemperature,
  formatVisibility,
  formatWind,
  metarAge,
  normaliseStations,
} from '../models/metar-view';

const NOW = Date.UTC(2026, 10, 21, 19, 0);

const METAR: MetarDto = {
  station: 'EGLL',
  raw: 'EGLL 211820Z 24012G22KT 210V280 6000 -RA BKN012 OVC025CB 11/09 Q1009 TEMPO 3000 RA',
  observedAt: NOW - 40 * 60_000,
  automated: false,
  wind: { directionDeg: 240, speedKt: 12, gustKt: 22, variableFromDeg: 210, variableToDeg: 280 },
  visibility: { meters: 6000, orMore: false },
  cavok: false,
  weather: ['-RA'],
  clouds: [
    { cover: 'BKN', baseFt: 1200, convective: null },
    { cover: 'OVC', baseFt: 2500, convective: 'CB' },
  ],
  temperatureC: 11,
  dewpointC: 9,
  qnhHpa: 1009,
  altimeterInHg: 29.8,
  ceilingFt: 1200,
  flightCategory: 'MVFR',
  trend: 'TEMPO 3000 RA',
};

describe('METAR display', () => {
  it('formats wind, visibility, clouds, temperature and pressure', () => {
    expect(formatWind(METAR.wind)).toBe('240° 12G22 kt (210V280)');
    expect(
      formatWind({
        ...METAR.wind!,
        directionDeg: null,
        gustKt: null,
        variableFromDeg: null,
        variableToDeg: null,
        speedKt: 2,
      }),
    ).toBe('VRB 2 kt');
    expect(
      formatWind({
        directionDeg: 0,
        speedKt: 0,
        gustKt: null,
        variableFromDeg: null,
        variableToDeg: null,
      }),
    ).toBe('Calm');
    expect(
      formatWind({
        directionDeg: 0,
        speedKt: 5,
        gustKt: null,
        variableFromDeg: null,
        variableToDeg: null,
      }),
    ).toBe('360° 5 kt');
    expect(formatWind(null)).toBeNull();
    expect(formatVisibility(METAR)).toBe('6 km');
    expect(formatVisibility({ visibility: { meters: 400, orMore: false }, cavok: false })).toBe(
      '400 m',
    );
    expect(formatVisibility({ visibility: { meters: 10_000, orMore: true }, cavok: true })).toBe(
      '10 km or more',
    );
    expect(formatVisibility({ visibility: { meters: 10_000, orMore: false }, cavok: false })).toBe(
      '10 km',
    );
    expect(formatVisibility({ visibility: null, cavok: false })).toBeNull();
    expect(formatClouds(METAR)).toBe('BKN 1 200 ft · OVC 2 500 ft CB');
    expect(formatClouds({ clouds: [], cavok: true })).toBe('CAVOK');
    expect(formatClouds({ clouds: [], cavok: false })).toBe('No cloud reported');
    expect(
      formatClouds({ clouds: [{ cover: 'FEW', baseFt: null, convective: null }], cavok: false }),
    ).toBe('FEW ///');
    expect(formatTemperature({ temperatureC: -2, dewpointC: -8 })).toBe('−2° / −8° C');
    expect(formatTemperature({ temperatureC: 5, dewpointC: null })).toBe('5° C');
    expect(formatTemperature({ temperatureC: null, dewpointC: null })).toBeNull();
    expect(formatPressure(METAR)).toBe('1009 hPa · 29.80 inHg');
    expect(formatPressure({ qnhHpa: 1013, altimeterInHg: null })).toBe('1013 hPa');
    expect(formatPressure({ qnhHpa: null, altimeterInHg: null })).toBeNull();
  });

  it('flags old reports', () => {
    expect(metarAge(NOW - 40 * 60_000, NOW)).toEqual({ label: '40 min ago', old: false });
    expect(metarAge(NOW - 125 * 60_000, NOW)).toEqual({ label: '2 h 05 ago', old: true });
    expect(metarAge(null, NOW)).toBeNull();
  });

  it('keeps unique, valid station codes', () => {
    expect(normaliseStations(['lfpg', 'LFPG', ' egll ', 'PARIS', null, undefined, 'K1G4'])).toEqual(
      ['LFPG', 'EGLL', 'K1G4'],
    );
  });
});

type Fetch = (url: string) => Promise<Response>;
let fetchMock: ReturnType<typeof vi.fn<Fetch>>;

const response = (stations: string[]): MetarResponse => ({
  reports: stations.map((station) =>
    station === 'EGLL'
      ? { station, raw: METAR.raw, metar: METAR, fetchedAt: NOW }
      : { station, raw: null, metar: null, fetchedAt: NOW },
  ),
});

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <AppProviders queryClient={queryClient}>
      <WeatherPage flight={[{ icao: 'EGLL', roles: ['ARR'] }]} />
    </AppProviders>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  usePreferencesStore.setState({ theme: { kind: 'preset', id: 'dark' }, weatherStations: [] });
  fetchMock = vi.fn<Fetch>((url) => {
    const ids = new URL(url, 'http://test').searchParams.get('ids') ?? '';
    return Promise.resolve(Response.json(response(ids.split(','))));
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Weather page', () => {
  it('shows the flight airports, then stations the pilot adds and removes', async () => {
    renderPage();
    const egll = await screen.findByRole('article', { name: 'METAR EGLL' });
    expect(within(egll).getByText('ARR')).toBeTruthy();
    expect(within(egll).getByText('MVFR')).toBeTruthy();
    expect(within(egll).getByText('240° 12G22 kt (210V280)')).toBeTruthy();
    expect(within(egll).getByText(METAR.raw)).toBeTruthy();
    expect(within(egll).getByText('40 min ago')).toBeTruthy();

    const input = screen.getByRole('textbox', { name: /Add a METAR station/ });
    fireEvent.change(input, { target: { value: 'zzzz9' } });
    expect((input as HTMLInputElement).value).toBe('ZZZZ');
    fireEvent.click(screen.getByRole('button', { name: 'Add station' }));
    expect(usePreferencesStore.getState().weatherStations).toEqual(['ZZZZ']);
    const zzzz = await screen.findByRole('article', { name: 'METAR ZZZZ' });
    expect(within(zzzz).getByText('No current METAR for this station.')).toBeTruthy();
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/api/v1/weather/metar?ids=EGLL,ZZZZ');

    fireEvent.click(within(zzzz).getByRole('button', { name: 'Remove ZZZZ' }));
    await waitFor(() => {
      expect(screen.queryByRole('article', { name: 'METAR ZZZZ' })).toBeNull();
    });
  });

  it('explains what to do without any station', () => {
    const queryClient = new QueryClient();
    render(
      <AppProviders queryClient={queryClient}>
        <WeatherPage flight={[]} />
      </AppProviders>,
    );
    expect(screen.getByText(/Load a flight plan, or add a station/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
