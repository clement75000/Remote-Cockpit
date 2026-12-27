import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import {
  buildAirport,
  buildTaxiGraph,
  parseTaxiInstruction,
  resolveTaxiRoute,
  type AirportSourceData,
  type TaxiRoute,
} from '@remote-cockpit/maps';
import { resolveTheme } from '@remote-cockpit/ui';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import type { MapViewProps } from '../map/MapView';
import { MovingMap } from '../components/MovingMap';
import { TaxiPanel } from '../components/TaxiPanel';
import { buildMapStyle } from '../models/map-style';
import { describeTaxiAlert } from '../models/taxi-alerts';
import { TAXI_ROUTE_SOURCE, assignedRunway, taxiRouteFeatures } from '../models/taxi-route-layers';
import { TaxiPage } from '../components/NavigationPages';
import { useAlertStore } from '../../alerts';
import {
  canAddToken,
  clearanceText,
  connectedTaxiways,
  nextTaxiwayChips,
  runwayDesignators,
  taxiwayNames,
} from '../models/clearance-chips';
import { useAirportSelectionStore } from '../state/airport-selection-store';
import { useTaxiRouteStore } from '../state/taxi-route-store';

vi.mock('../map/MapView', () => ({
  MapView: (props: MapViewProps) => (
    <div data-testid="map-view" data-route={props.route?.readback ?? ''} />
  ),
}));

const g = (lat: number, lon: number) => ({ lat, lon });
const SOURCE: AirportSourceData = {
  icao: 'LFXX',
  iata: null,
  name: 'Testville',
  reference: g(49.01, 2.55),
  elevationM: 0,
  runways: [
    {
      id: 'r',
      ref: '09/27',
      centerline: [g(49.01, 2.51), g(49.01, 2.59)],
      widthM: 45,
      surface: null,
    },
  ],
  taxiways: [
    {
      id: 'a',
      kind: 'taxiway',
      name: 'A',
      centerline: [g(49.012, 2.51), g(49.012, 2.55), g(49.012, 2.59)],
      widthM: 23,
    },
    {
      id: 'a1',
      kind: 'taxiway',
      name: 'A1',
      centerline: [g(49.012, 2.51), g(49.011, 2.51), g(49.01, 2.51)],
      widthM: 23,
    },
  ],
  areas: [],
  stands: [],
  holdingPoints: [{ id: 'h', name: 'A1', position: g(49.011, 2.51) }],
  hotspots: [],
  source: { provider: 'test', attribution: 'test', fetchedAt: 0 },
};
const AIRPORT = buildAirport(SOURCE);
const CLEARANCE = 'TAXI VIA A A1 HOLD SHORT 09';

function resolve(): TaxiRoute {
  const instruction = parseTaxiInstruction(CLEARANCE);
  if (!instruction.ok) throw new Error('parse');
  const graph = buildTaxiGraph(AIRPORT.taxiways, AIRPORT.runways);
  const route = resolveTaxiRoute(AIRPORT, graph, instruction.value, g(49.012, 2.55));
  if (!route.ok) throw new Error('route');
  return route.value;
}
const ROUTE = resolve();

function renderAt(ui: React.ReactNode, lat: number, lon: number, heading = 270) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(queryKeys.mapSources(), { sources: [], terrain: null });
  queryClient.setQueryData(queryKeys.aircraftState(), {
    sampledAt: Date.now(),
    position: {
      lat,
      lon,
      altitudeMsl: 0,
      indicatedAltitude: 0,
      heading,
      track: heading,
      groundSpeed: 12,
      indicatedAirspeed: 0,
      verticalSpeed: 0,
      onGround: true,
    },
  });
  queryClient.setQueryData(queryKeys.airport('LFXX'), { airport: AIRPORT, stale: false });
  render(<AppProviders queryClient={queryClient}>{ui}</AppProviders>);
}

const json = (status: number, body: unknown) =>
  Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });

type Fetch = (url: string, init?: RequestInit) => Promise<unknown>;
let fetchMock: ReturnType<typeof vi.fn<Fetch>>;
beforeEach(() => {
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  usePreferencesStore.setState({ theme: { kind: 'preset', id: 'dark' } });
  useAirportSelectionStore.setState({ selection: { mode: 'manual', icao: 'LFXX' } });
  useTaxiRouteStore.setState({ active: null });
  fetchMock = vi.fn<Fetch>(() => Promise.reject(new TypeError('no network in tests')));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('taxi route on the map', () => {
  it('draws the route, the clearance limit and its label inside the style', () => {
    const kinds = taxiRouteFeatures(ROUTE).features.map((f) => f.properties.layer);
    expect(kinds).toEqual(['route', 'limit']);
    expect(taxiRouteFeatures(null).features).toEqual([]);
    // With the airport, the runway of the HOLD SHORT is drawn too (cyan, under the route).
    const withRunway = taxiRouteFeatures(ROUTE, AIRPORT).features;
    expect(withRunway[0]?.properties).toEqual({ layer: 'assignedRunway', runway: '09' });
    expect(assignedRunway(ROUTE, null)).toBeNull();
    const built = resolveTheme({ kind: 'preset', id: 'dark' });
    const style = buildMapStyle([], built, { airport: AIRPORT, route: ROUTE });
    expect(style.sources[TAXI_ROUTE_SOURCE]).toBeDefined();
    const ids = style.layers.map((l) => l.id);
    // Route over the airport surfaces, under the airport labels; its limit marker on top.
    expect(ids.indexOf('taxi-route')).toBeGreaterThan(ids.indexOf('airport-runway'));
    expect(ids.indexOf('taxi-route')).toBeLessThan(ids.indexOf('airport-taxiway-label'));
    expect(ids.indexOf('taxi-limit-label')).toBeGreaterThan(ids.indexOf('airport-runway-label'));
    // The own-ship is drawn over the whole map (the overlay), never inside the style.
    expect(ids).not.toContain('ownship');
  });
});

describe('describeTaxiAlert', () => {
  it('words every alert, keeping numbers out of the announced title', () => {
    const views = [
      describeTaxiAlert({ kind: 'limitPassed', severity: 'warning', limit: 'HOLD SHORT RWY 09' }),
      describeTaxiAlert({ kind: 'onRunway', severity: 'warning', runway: '09/27', cleared: false }),
      describeTaxiAlert({ kind: 'onRunway', severity: 'caution', runway: '09/27', cleared: true }),
      describeTaxiAlert({
        kind: 'runwayAhead',
        severity: 'caution',
        runway: '09/27',
        distanceM: 80,
        cleared: true,
      }),
      describeTaxiAlert({
        kind: 'runwayAhead',
        severity: 'warning',
        runway: '09/27',
        distanceM: 80,
        cleared: false,
      }),
      describeTaxiAlert({ kind: 'offRoute', severity: 'caution', crossTrackM: 22 }),
      describeTaxiAlert({ kind: 'wrongTaxiway', severity: 'caution', taxiway: 'C' }),
      describeTaxiAlert({
        kind: 'limitAhead',
        severity: 'caution',
        limit: 'HOLD SHORT RWY 09',
        distanceM: 64,
      }),
      describeTaxiAlert({ kind: 'limitReached', severity: 'advisory', limit: 'HOLD SHORT RWY 09' }),
    ];
    expect(views.map((v) => v.title)).toEqual([
      'STOP: HOLD SHORT RWY 09 PASSED',
      'ON RWY 09/27: NOT CLEARED',
      'CROSSING RWY 09/27',
      'RWY 09/27 AHEAD',
      'RWY 09/27 AHEAD: NOT CLEARED',
      'OFF ROUTE',
      'TWY C NOT IN CLEARANCE',
      'HOLD SHORT RWY 09 AHEAD',
      'HOLD SHORT RWY 09',
    ]);
    for (const view of views) expect(view.title).not.toMatch(/\d+ m/);
    expect(views[3]?.detail).toBe('80 m, crossing cleared');
    expect(views[7]?.detail).toBe('64 m');
  });
});

describe('clearance chips', () => {
  it('writes the tokens as the parser reads them', () => {
    expect(clearanceText([])).toBe('');
    expect(
      clearanceText([
        { kind: 'taxiway', name: 'A' },
        { kind: 'cross', runway: '27' },
        { kind: 'taxiway', name: 'A1' },
        { kind: 'holdShort', runway: '09' },
      ]),
    ).toBe('TAXI VIA A CROSS 27 A1 HOLD SHORT 09');
    expect(canAddToken([{ kind: 'holdShort', runway: '09' }])).toBe(false);
    expect(canAddToken([{ kind: 'taxiway', name: 'A' }])).toBe(true);
  });

  it('offers runway ends and the taxiways meeting the last one', () => {
    expect(runwayDesignators(AIRPORT)).toEqual(['09', '27']);
    expect(runwayDesignators(null)).toEqual([]);
    expect(taxiwayNames(AIRPORT)).toEqual(['A', 'A1']);
    expect(connectedTaxiways(AIRPORT, 'A')).toEqual(['A1']);
    expect(connectedTaxiways(AIRPORT, 'Z')).toEqual(['A', 'A1']);
    expect(connectedTaxiways(null, 'A')).toEqual([]);
    expect(nextTaxiwayChips(AIRPORT, [])).toEqual(['A', 'A1']);
    expect(
      nextTaxiwayChips(AIRPORT, [
        { kind: 'taxiway', name: 'A1' },
        { kind: 'cross', runway: '09' },
      ]),
    ).toEqual(['A']);
  });

  it('follows unnamed links and never offers the taxiway just left', () => {
    // N meets B; B reaches Q only through an unnamed link (as at the mock LFPG).
    const linked = buildAirport({
      ...SOURCE,
      taxiways: [
        {
          id: 'n',
          kind: 'taxiway',
          name: 'N',
          centerline: [g(49.0, 2.5), g(49.001, 2.5)],
          widthM: null,
        },
        {
          id: 'b',
          kind: 'taxiway',
          name: 'B',
          centerline: [g(49.001, 2.5), g(49.001, 2.51)],
          widthM: null,
        },
        {
          id: 'l',
          kind: 'taxilane',
          name: null,
          centerline: [g(49.001, 2.51), g(49.002, 2.511)],
          widthM: null,
        },
        {
          id: 'q',
          kind: 'taxiway',
          name: 'Q',
          centerline: [g(49.002, 2.511), g(49.002, 2.52)],
          widthM: null,
        },
      ],
    });
    expect(connectedTaxiways(linked, 'B')).toEqual(['N', 'Q']);
    expect(connectedTaxiways(linked, 'Q')).toEqual(['B']);
    expect(
      nextTaxiwayChips(linked, [
        { kind: 'taxiway', name: 'N' },
        { kind: 'taxiway', name: 'B' },
      ]),
    ).toEqual(['Q']);
    expect(
      nextTaxiwayChips(linked, [
        { kind: 'taxiway', name: 'B' },
        { kind: 'taxiway', name: 'N' },
      ]),
    ).toEqual([]);
  });
});

describe('TaxiPanel', () => {
  it('sends the clearance with the aircraft position and shows the read-back', async () => {
    fetchMock.mockImplementation(() => json(200, { route: ROUTE }));
    renderAt(<TaxiPanel />, 49.012, 2.55);
    fireEvent.click(screen.getByRole('button', { name: '⌨ Type instead' }));
    fireEvent.change(screen.getByRole('textbox', { name: /ATC clearance/ }), {
      target: { value: 'taxi via a a1 hold short 09' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Show route' }));
    expect(await screen.findByText(ROUTE.readback)).toBeDefined();
    const [url, init] = fetchMock.mock.calls[0] ?? [''];
    expect(url).toBe('/api/v1/airports/LFXX/taxi-route');
    expect(JSON.parse(init?.body as string)).toEqual({
      instruction: 'TAXI VIA A A1 HOLD SHORT 09',
      from: { lat: 49.012, lon: 2.55 },
    });
    expect(screen.getByRole('list', { name: 'Route legs' }).textContent).toContain('A1');
    expect(useTaxiRouteStore.getState().active?.icao).toBe('LFXX');

    fireEvent.click(screen.getByRole('button', { name: 'Clear route' }));
    expect(useTaxiRouteStore.getState().active).toBeNull();
  });

  it('builds the clearance by touch from the taxiways meeting the last one', async () => {
    fetchMock.mockImplementation(() => json(200, { route: ROUTE }));
    renderAt(<TaxiPanel />, 49.012, 2.55);
    const pad = screen.getByRole('group', { name: 'Clearance by touch' });
    fireEvent.click(within(pad).getByRole('button', { name: 'A' }));
    // After A only A1 meets it.
    expect(within(pad).queryByRole('button', { name: 'A' })).toBeNull();
    fireEvent.click(within(pad).getByRole('button', { name: 'A1' }));
    // A was just left, so it is offered only from the full list.
    expect(within(pad).queryByRole('button', { name: 'A' })).toBeNull();
    fireEvent.click(within(pad).getByRole('button', { name: 'Show all taxiways' }));
    expect(within(pad).getByRole('button', { name: 'A' })).toBeDefined();
    fireEvent.click(within(pad).getByRole('button', { name: 'Show all taxiways' }));
    fireEvent.click(within(pad).getByRole('button', { name: 'HOLD SHORT ▾' }));
    fireEvent.click(within(pad).getByRole('button', { name: '09' }));
    expect(within(pad).getByRole('status', { name: 'Clearance' }).textContent).toBe(
      'TAXI VIA A A1 HOLD SHORT 09',
    );
    fireEvent.click(within(pad).getByRole('button', { name: 'SET ROUTE' }));
    expect(await screen.findByText(ROUTE.readback)).toBeDefined();
    const [, init] = fetchMock.mock.calls[0] ?? [''];
    expect(JSON.parse(init?.body as string)).toMatchObject({
      instruction: 'TAXI VIA A A1 HOLD SHORT 09',
    });
    fireEvent.click(within(pad).getByRole('button', { name: 'Remove the last element' }));
    expect(within(pad).getByRole('status', { name: 'Clearance' }).textContent).toBe(
      'TAXI VIA A A1',
    );
  });

  it('shows why a clearance was rejected', async () => {
    fetchMock.mockImplementation(() =>
      json(422, {
        type: 'x',
        title: 'No route for this clearance',
        status: 422,
        code: 'TAXI_ROUTE_NOT_FOUND',
        detail: 'Taxiway Q is not in the airport data.',
      }),
    );
    renderAt(<TaxiPanel />, 49.012, 2.55);
    fireEvent.click(screen.getByRole('button', { name: '⌨ Type instead' }));
    fireEvent.change(screen.getByRole('textbox', { name: /ATC clearance/ }), {
      target: { value: 'taxi via q hold short 09' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Show route' }));
    expect(await screen.findByText('Taxiway Q is not in the airport data.')).toBeDefined();
  });

  it('asks for an airport first', () => {
    useAirportSelectionStore.setState({ selection: { mode: 'auto' } });
    renderAt(<TaxiPanel />, 49.012, 2.55);
    expect(screen.getByText('Select an airport first.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'SET ROUTE' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: '⌨ Type instead' }));
    expect(screen.getByRole('button', { name: 'Show route' })).toHaveProperty('disabled', true);
  });
});

describe('MovingMap with a cleared route', () => {
  it('shows remaining distance, the next taxiway and the route on the map', async () => {
    useTaxiRouteStore.setState({ active: { icao: 'LFXX', clearance: CLEARANCE, route: ROUTE } });
    renderAt(<MovingMap />, 49.012, 2.54);
    expect((await screen.findByTestId('map-view')).dataset.route).toBe(ROUTE.readback);
    expect(
      screen.getByRole('group', { name: /^Remaining taxi distance, \d+ metres$/ }),
    ).toBeDefined();
    expect(screen.getByRole('group', { name: 'Next taxiway, A1' })).toBeDefined();
    // On the airport diagram: GATE / TAXI / RWY zoom presets beside the zoom keys.
    expect(screen.getByRole('button', { name: 'Zoom to the gate area' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Zoom out to the whole runway' })).toBeDefined();
    // The taxi alerts reach the global alert log (with their stable wording only).
    expect(useAlertStore.getState().entries.every((entry) => entry.source === 'taxi')).toBe(true);
  });

  it('keeps the clearance in a bottom sheet over the full-screen map on a phone', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 599px)',
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    useTaxiRouteStore.setState({ active: { icao: 'LFXX', clearance: CLEARANCE, route: ROUTE } });
    renderAt(<TaxiPage />, 49.012, 2.54);
    await screen.findByTestId('map-view');
    const handle = screen.getByRole('button', { name: 'TAXI: expand' });
    expect(handle.textContent).toContain(ROUTE.readback);
    fireEvent.click(handle);
    expect(screen.getByRole('group', { name: 'Clearance by touch' })).toBeDefined();
  });

  it('raises a polite hold-short caution before the limit', async () => {
    useTaxiRouteStore.setState({ active: { icao: 'LFXX', clearance: CLEARANCE, route: ROUTE } });
    renderAt(<MovingMap />, 49.0114, 2.51, 180);
    await screen.findByTestId('map-view');
    const caution = screen.getByText('HOLD SHORT RWY 09 AHEAD');
    expect(caution.getAttribute('role')).toBe('status');
    expect(screen.queryAllByRole('alert')).toEqual([]);
  });

  it('warns assertively when the aircraft is past the hold-short point', async () => {
    useTaxiRouteStore.setState({ active: { icao: 'LFXX', clearance: CLEARANCE, route: ROUTE } });
    renderAt(<MovingMap />, 49.0104, 2.51, 180);
    await screen.findByTestId('map-view');
    const alerts = screen.getAllByRole('alert').map((a) => a.textContent);
    expect(alerts).toContain('STOP: HOLD SHORT RWY 09 PASSED');
  });

  it('ignores a route cleared at another airport', async () => {
    useTaxiRouteStore.setState({ active: { icao: 'EGLL', clearance: CLEARANCE, route: ROUTE } });
    renderAt(<MovingMap />, 49.012, 2.54);
    expect((await screen.findByTestId('map-view')).dataset.route).toBe('');
    expect(screen.queryByRole('group', { name: /Remaining taxi distance/ })).toBeNull();
  });
});
