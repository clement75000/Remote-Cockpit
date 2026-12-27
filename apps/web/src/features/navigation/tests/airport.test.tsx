import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { buildAirport, type AirportSourceData } from '@remote-cockpit/maps';
import { resolveTheme } from '@remote-cockpit/ui';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import type { MapViewProps } from '../map/MapView';
import { AirportPanel } from '../components/AirportPanel';
import { MovingMap } from '../components/MovingMap';
import {
  AIRPORT_SOURCE,
  airportFeatures,
  airportLayers,
  labelImageId,
  metresWide,
  parseLabelImageId,
} from '../models/airport-layers';
import { describeLocation } from '../models/airport-location';
import { buildMapStyle } from '../models/map-style';
import { useAirportSelectionStore } from '../state/airport-selection-store';

vi.mock('../map/MapView', () => ({
  MapView: (props: MapViewProps) => (
    <div data-testid="map-view" data-airport={props.airport?.icao ?? ''} />
  ),
}));

const SOURCE: AirportSourceData = {
  icao: 'LFXX',
  iata: 'XXX',
  name: 'Testville',
  reference: { lat: 49.01, lon: 2.55 },
  elevationM: 119.5,
  runways: [
    {
      id: 'r',
      ref: '09/27',
      centerline: [
        { lat: 49.01, lon: 2.51 },
        { lat: 49.01, lon: 2.59 },
      ],
      widthM: 45,
      surface: 'asphalt',
    },
  ],
  taxiways: [
    {
      id: 't',
      kind: 'taxiway',
      name: 'A',
      centerline: [
        { lat: 49.012, lon: 2.51 },
        { lat: 49.012, lon: 2.59 },
      ],
      widthM: 23,
    },
  ],
  areas: [
    {
      id: 'a',
      kind: 'apron',
      name: null,
      outline: [
        { lat: 49.013, lon: 2.51 },
        { lat: 49.013, lon: 2.52 },
        { lat: 49.014, lon: 2.52 },
      ],
    },
  ],
  stands: [{ id: 's', kind: 'stand', name: 'K12', position: { lat: 49.0135, lon: 2.515 } }],
  holdingPoints: [{ id: 'h', name: 'A1', position: { lat: 49.011, lon: 2.51 } }],
  hotspots: [],
  source: {
    provider: 'overpass',
    attribution: '© OpenStreetMap contributors (ODbL)',
    fetchedAt: 0,
  },
};
const AIRPORT = buildAirport(SOURCE);

describe('airport map layers', () => {
  it('turn the airport into one GeoJSON source with a feature per element', () => {
    const layers = airportFeatures(AIRPORT).features.map((f) => f.properties.layer);
    expect(layers.sort()).toEqual(
      ['apron', 'hold', 'runway', 'runwayEnd', 'runwayEnd', 'stand', 'taxiway'].sort(),
    );
    expect(airportFeatures(null).features).toEqual([]);
  });

  it('carry the airport and its attribution inside the map style', () => {
    const built = resolveTheme({ kind: 'preset', id: 'night' });
    const style = buildMapStyle([], built, { airport: AIRPORT });
    expect(style.sources[AIRPORT_SOURCE]).toMatchObject({
      attribution: '© OpenStreetMap contributors (ODbL)',
    });
    const ids = style.layers.map((l) => l.id);
    // The own-ship is drawn over the whole map (the overlay), never inside the style.
    expect(ids).not.toContain('ownship');
    const centreline = airportLayers(built, 49).find((l) => l.id === 'airport-taxiway-centerline');
    expect(centreline?.paint).toMatchObject({ 'line-color': built.theme.avTaxiway });
  });

  it('round-trip label image ids, which carry the theme', () => {
    const id = labelImageId('taxiway', 'night', 'A|1');
    expect(parseLabelImageId(id)).toEqual({ style: 'taxiway', text: 'A|1' });
    expect(parseLabelImageId('ownship-night')).toBeNull();
    expect(parseLabelImageId('label|bogus|night|A')).toBeNull();
  });

  it('draw features at their real width in metres', () => {
    const expression = metresWide(0);
    // At the equator, zoom 22: 512 px tiles, 40,075 km circumference → ~0.019 m per pixel.
    const atZ22 = expression[6] as ['*', unknown, number];
    expect(1 / atZ22[2]).toBeCloseTo(0.0187, 3);
  });
});

describe('describeLocation', () => {
  it('uses chart abbreviations and keeps the centreline offset', () => {
    expect(
      describeLocation({
        kind: 'runway',
        runway: '09/27',
        facing: '27',
        offsetM: 1.2,
        fromThresholdM: 3,
      }),
    ).toEqual({ short: 'RWY 27', spoken: 'Runway 27', offsetM: 1.2 });
    expect(
      describeLocation({
        kind: 'runway',
        runway: '09/27',
        facing: null,
        offsetM: 0,
        fromThresholdM: 3,
      })?.short,
    ).toBe('RWY 09/27');
    expect(
      describeLocation({ kind: 'taxiway', taxiway: 'A3', taxiwayKind: 'taxiway', offsetM: 2 }),
    ).toEqual({ short: 'TWY A3', spoken: 'Taxiway A3', offsetM: 2 });
    expect(
      describeLocation({ kind: 'taxiway', taxiway: null, taxiwayKind: 'taxilane', offsetM: 2 })
        ?.spoken,
    ).toBe('Unnamed taxilane');
    expect(describeLocation({ kind: 'stand', stand: 'K12', distanceM: 1 })?.short).toBe(
      'STAND K12',
    );
    expect(describeLocation({ kind: 'stand', stand: null, distanceM: 1 })?.short).toBe('STAND');
    expect(describeLocation({ kind: 'apron', apron: 'North' })?.spoken).toBe('Apron North');
    expect(describeLocation({ kind: 'none' })).toBeNull();
    expect(describeLocation(null)).toBeNull();
  });
});

function renderWith(
  ui: React.ReactNode,
  position: { lat: number; lon: number; onGround: boolean },
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(queryKeys.mapSources(), { sources: [], terrain: null });
  queryClient.setQueryData(queryKeys.aircraftState(), {
    sampledAt: Date.now(),
    position: {
      ...position,
      altitudeMsl: 392,
      indicatedAltitude: 392,
      heading: 268,
      track: 268,
      groundSpeed: 10,
      indicatedAirspeed: 0,
      verticalSpeed: 0,
    },
  });
  queryClient.setQueryData(queryKeys.airport('LFXX'), { airport: AIRPORT, stale: false });
  render(<AppProviders queryClient={queryClient}>{ui}</AppProviders>);
}

beforeEach(() => {
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  usePreferencesStore.setState({ theme: { kind: 'preset', id: 'dark' } });
  useAirportSelectionStore.setState({ selection: { mode: 'manual', icao: 'LFXX' } });
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new TypeError('no network in tests'))),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AirportPanel', () => {
  it('shows the selected airport, its runways and where the data comes from', () => {
    renderWith(<AirportPanel />, { lat: 49.012, lon: 2.55, onGround: true });
    expect(screen.getByText('Testville')).toBeDefined();
    expect(screen.getByText('Elevation 392 ft')).toBeDefined();
    expect(screen.getByRole('list', { name: 'Runways' }).textContent).toContain('RWY 09/27');
    expect(screen.getByText(/© OpenStreetMap contributors \(ODbL\)/)).toBeDefined();
    expect(screen.getByText(/No hotspot data from this source/)).toBeDefined();
  });

  it('validates the ICAO code before switching airport, and returns to nearest', () => {
    renderWith(<AirportPanel />, { lat: 49.012, lon: 2.55, onGround: true });
    const input = screen.getByRole('textbox', { name: 'ICAO code' });
    fireEvent.change(input, { target: { value: 'lf' } });
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    expect(screen.getByText(/four-character ICAO code/)).toBeDefined();
    fireEvent.change(input, { target: { value: 'egll' } });
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    expect(useAirportSelectionStore.getState().selection).toEqual({ mode: 'manual', icao: 'EGLL' });
    fireEvent.click(screen.getByRole('button', { name: 'Nearest airport' }));
    expect(useAirportSelectionStore.getState().selection).toEqual({ mode: 'auto' });
  });
});

describe('MovingMap with an airport', () => {
  it('passes the airport to the map and shows where the aircraft is on it', async () => {
    renderWith(<MovingMap />, { lat: 49.01205, lon: 2.55, onGround: true });
    expect((await screen.findByTestId('map-view')).dataset.airport).toBe('LFXX');
    expect(screen.getByRole('group', { name: 'Position on airport, TWY A' })).toBeDefined();
    // 5.6 m north of the 49.012° parallel, but the straight (great-circle) taxiway between its
    // two end points bows 0.8 m north over 5.8 km: the true offset is 4.8 m.
    expect(
      screen.getByRole('group', { name: 'Distance from centreline, 4.8 metres' }),
    ).toBeDefined();
  });

  it('says when the aircraft is off the airport', async () => {
    renderWith(<MovingMap />, { lat: 49.2, lon: 2.55, onGround: false });
    await screen.findByTestId('map-view');
    expect(screen.getByRole('group', { name: 'Position on airport, OFF AIRPORT' })).toBeDefined();
    expect(screen.queryByRole('group', { name: /Distance from centreline/ })).toBeNull();
  });
});
