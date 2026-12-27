import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { buildFlightPlan, destinationPoint, meters, type GeoPoint } from '@remote-cockpit/domain';
import { resolveTheme } from '@remote-cockpit/ui';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { applyServerMessage } from '../../../shared/telemetry/bridge';
import type { MapViewProps } from '../map/MapView';
import { FlightPlanPanel } from '../components/FlightPlanPanel';
import { MovingMap } from '../components/MovingMap';
import { simBriefRequest } from '../hooks/use-flight-plan';
import { flightPlanFeatures, flightPlanLayers } from '../models/flight-plan-layers';
import { formatAltitude, formatConstraint, formatDuration } from '../models/flight-plan-format';
import { activeRowScrollTop, legPointDistances, markersByLeg } from '../models/flight-plan-markers';
import { buildMapStyle } from '../models/map-style';

vi.mock('../map/MapView', () => ({
  MapView: (props: MapViewProps) => (
    <div
      data-testid="map-view"
      data-plan={props.flightPlan?.plan.id ?? ''}
      data-active={String(props.flightPlan?.activeLegIndex ?? '')}
    />
  ),
}));

const NM = 1852;
const at = (from: GeoPoint, bearing: number, nm: number) =>
  destinationPoint(from, bearing, meters(nm * NM));
const ORIGIN = { lat: 49.0097, lon: 2.5479 };
const WP1 = at(ORIGIN, 270, 20);
const WP2 = at(WP1, 0, 40);
const DEST = at(WP2, 45, 30);
const PLAN = buildFlightPlan({
  id: 'plan-1',
  source: 'simbrief',
  importedAt: 0,
  callsign: 'AFR1080',
  origin: { icao: 'LFPG', name: null, position: ORIGIN, runway: '27L', elevationFt: 392 },
  destination: { icao: 'EGLL', name: null, position: DEST, runway: '27R', elevationFt: 83 },
  alternate: null,
  cruiseAltitudeFt: 35_000,
  route: 'OPAL5A OPALE UN859 BIG',
  approach: null,
  waypoints: [
    {
      ident: 'OPALE',
      name: null,
      kind: 'fix',
      position: WP1,
      via: 'OPAL5A',
      segment: 'sid',
      plannedAltitudeFt: 8_000,
      constraints: [{ kind: 'altAtOrAbove', altitudeFt: 6_000 }],
    },
    {
      ident: 'BIG',
      name: null,
      kind: 'navaid',
      position: WP2,
      via: 'UN859',
      segment: 'enroute',
      plannedAltitudeFt: 35_000,
    },
    {
      ident: 'EGLL',
      name: null,
      kind: 'airport',
      position: DEST,
      via: null,
      segment: 'destination',
      plannedAltitudeFt: 83,
    },
  ],
});
const PROGRESS = {
  planId: 'plan-1',
  activeLegIndex: 1,
  distanceToNextNm: 12.3,
  crossTrackNm: 0.2,
  timeToNextS: 105,
  distanceToDestinationNm: 42.3,
  complete: false,
};

function renderWith(
  ui: React.ReactNode,
  options: { plan?: typeof PLAN | null; progress?: typeof PROGRESS | null } = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(queryKeys.mapSources(), { sources: [], terrain: null });
  queryClient.setQueryData(queryKeys.aircraftState(), {
    sampledAt: Date.now(),
    position: {
      ...WP1,
      altitudeMsl: 20_000,
      indicatedAltitude: 20_000,
      heading: 0,
      track: 0,
      groundSpeed: 420,
      indicatedAirspeed: 300,
      verticalSpeed: 0,
      onGround: false,
    },
  });
  queryClient.setQueryData(
    queryKeys.flightPlan(),
    options.plan === undefined ? PLAN : options.plan,
  );
  queryClient.setQueryData(
    queryKeys.flightPlanProgress(),
    options.progress === undefined ? PROGRESS : options.progress,
  );
  render(
    <MemoryRouter>
      <AppProviders queryClient={queryClient}>{ui}</AppProviders>
    </MemoryRouter>,
  );
  return queryClient;
}

const json = (status: number, body: unknown) =>
  Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
type Fetch = (url: string, init?: RequestInit) => Promise<unknown>;
let fetchMock: ReturnType<typeof vi.fn<Fetch>>;
/** Requests other than the periodic FMS-link status poll (`GET /api/v1/flight-plan`). */
const actions = () =>
  fetchMock.mock.calls.filter(
    ([url, init]) => !(url === '/api/v1/flight-plan' && (init?.method ?? 'GET') === 'GET'),
  );

beforeEach(() => {
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  usePreferencesStore.setState({ theme: { kind: 'preset', id: 'dark' }, simBriefPilot: '' });
  fetchMock = vi.fn<Fetch>(() => Promise.reject(new TypeError('no network in tests')));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('flight plan formatting', () => {
  it('uses flight levels above 10,000 ft and MCDU constraint signs', () => {
    expect(formatAltitude(35_000)).toBe('FL350');
    expect(formatAltitude(6_000)).toBe('6,000 ft');
    expect(formatAltitude(null)).toBe('—');
    expect(formatConstraint({ kind: 'altAtOrAbove', altitudeFt: 6_000 })).toBe('+6000');
    expect(formatConstraint({ kind: 'altAtOrBelow', altitudeFt: 12_000 })).toBe('-FL120');
    expect(formatConstraint({ kind: 'altAt', altitudeFt: 5_000 })).toBe('5000');
    expect(formatConstraint({ kind: 'altWindow', lowerFt: 5_000, upperFt: 11_000 })).toBe(
      '+5000/-FL110',
    );
    expect(formatConstraint({ kind: 'speedAtOrBelow', speedKt: 250 })).toBe('≤250 kt');
    expect(formatConstraint({ kind: 'speedAtOrAbove', speedKt: 160 })).toBe('≥160 kt');
    expect(formatConstraint({ kind: 'speedAt', speedKt: 180 })).toBe('180 kt');
    expect(formatDuration(105)).toBe('1:45');
    expect(formatDuration(3_900)).toBe('1h05');
    expect(formatDuration(null)).toBeNull();
  });

  it('tells SimBrief usernames from numeric pilot IDs', () => {
    expect(simBriefRequest(' 123456 ')).toEqual({ userId: '123456' });
    expect(simBriefRequest('pilot_1')).toEqual({ username: 'pilot_1' });
  });
});

describe('flight plan map layers', () => {
  it('draws the route from the departure runway threshold when known', () => {
    const firstLeg = (plan: typeof PLAN) =>
      flightPlanFeatures(plan, null).features.find((f) => f.properties.layer === 'leg')?.geometry;
    expect(firstLeg(PLAN)?.coordinates[0]).toEqual([ORIGIN.lon, ORIGIN.lat]);
    const threshold = at(ORIGIN, 90, 1);
    const fromRunway = { ...PLAN, origin: { ...PLAN.origin, runwayThreshold: threshold } };
    expect(firstLeg(fromRunway)?.coordinates[0]).toEqual([threshold.lon, threshold.lat]);
  });

  it('marks legs flown, active or ahead, and labels the waypoints still to come', () => {
    const features = flightPlanFeatures(PLAN, 1).features;
    expect(
      features.filter((f) => f.properties.layer === 'leg').map((f) => f.properties.state),
    ).toEqual(['flown', 'active', 'ahead']);
    expect(
      flightPlanFeatures(PLAN, null).features.every((f) => f.properties.state === 'ahead'),
    ).toBe(true);
    expect(flightPlanFeatures(null, null).features).toEqual([]);
    const built = resolveTheme({ kind: 'preset', id: 'night' });
    const label = flightPlanLayers(built).find((l) => l.id === 'flight-plan-label');
    expect(label && 'filter' in label ? label.filter : null).toEqual([
      'all',
      ['==', ['get', 'layer'], 'waypoint'],
      ['!=', ['get', 'state'], 'flown'],
      ['!=', ['get', 'state'], 'missed'],
    ]);
    const ids = buildMapStyle([], built, {
      flightPlan: { plan: PLAN, activeLegIndex: 1 },
    }).layers.map((l) => l.id);
    expect(ids).toContain('flight-plan-leg');
    expect(ids).not.toContain('ownship');
  });
});

describe('telemetry bridge', () => {
  it('stores pushed plans and progress, and rejects malformed payloads', () => {
    const client = new QueryClient();
    expect(
      applyServerMessage(client, { v: 1, kind: 'snapshot', channel: 'flightPlan', payload: PLAN }),
    ).toBe(true);
    expect(client.getQueryData(queryKeys.flightPlan())).toMatchObject({ id: 'plan-1' });
    expect(
      applyServerMessage(client, {
        v: 1,
        kind: 'event',
        channel: 'flightPlan.progress',
        seq: 0,
        at: new Date().toISOString(),
        payload: PROGRESS,
      }),
    ).toBe(true);
    expect(client.getQueryData(queryKeys.flightPlanProgress())).toEqual(PROGRESS);
    expect(
      applyServerMessage(client, {
        v: 1,
        kind: 'snapshot',
        channel: 'flightPlan',
        payload: { id: 1 },
      }),
    ).toBe(false);
  });
});

/** The same plan with the FMS T/C on the first leg and T/D 10 NM after BIG. */
const PLAN_WITH_MARKERS = buildFlightPlan({
  ...PLAN,
  waypoints: PLAN.legs.map((leg) => ({ ...leg.to, ...leg })),
  markers: [
    { kind: 'tod', position: at(WP2, 45, 10) },
    { kind: 'toc', position: at(ORIGIN, 270, 15) },
  ],
});

describe('flight plan profile markers', () => {
  it('places T/C and T/D on the leg they lie on, measured from the previous waypoint', () => {
    const byLeg = markersByLeg(PLAN_WITH_MARKERS);
    expect([...byLeg.keys()]).toEqual([0, 2]);
    expect(byLeg.get(0)?.[0]).toMatchObject({ ident: '(T/C)' });
    expect(byLeg.get(0)?.[0]?.distanceFromPreviousNm).toBeCloseTo(15, 0);
    expect(byLeg.get(2)?.[0]).toMatchObject({ ident: '(T/D)' });
    expect(byLeg.get(2)?.[0]?.distanceFromPreviousNm).toBeCloseTo(10, 0);
    expect(markersByLeg(PLAN).size).toBe(0);
  });

  it('measures each row of a cut leg from the row above, and from the aircraft when active', () => {
    const tod = { kind: 'tod', ident: '(T/D)', distanceFromPreviousNm: 10 } as const;
    const labels = (live: number | null) =>
      legPointDistances(30, [tod], live).map((p) => [p.label, p.passed]);
    // Planned: T/D 10 NM after the previous waypoint, the waypoint 20 NM after the T/D.
    expect(labels(null)).toEqual([
      ['10', false],
      ['20', false],
    ]);
    // Active, T/D ahead: T/D from the aircraft, the waypoint still from the T/D.
    expect(labels(25)).toEqual([
      ['5.0', false],
      ['20', false],
    ]);
    // Active, T/D passed: the waypoint from the aircraft.
    expect(labels(12.3)).toEqual([
      ['10', true],
      ['12.3', false],
    ]);
  });

  it('keeps the FROM row visible above the active row when scrolling to it', () => {
    const geometry = { scrollTop: 40, boxTop: 100, headerHeight: 30, previousRowHeight: 28 };
    expect(activeRowScrollTop({ ...geometry, rowTop: 500 })).toBe(382);
    expect(activeRowScrollTop({ ...geometry, scrollTop: 0, rowTop: 150 })).toBe(0);
  });
});

describe('FlightPlanPanel', () => {
  it('shows the FMS T/D between the legs and scrolls to the active leg', () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    try {
      renderWith(<FlightPlanPanel fill />, { plan: PLAN_WITH_MARKERS });
      const table = screen.getByRole('table', { name: 'Flight plan legs' });
      const idents = within(table)
        .getAllByRole('rowheader')
        .map((cell) => cell.textContent);
      expect(idents).toEqual(['(T/C)', 'OPALE', 'BIG', '(T/D)', 'EGLL']);
      expect(within(table).getByTitle('Top of descent')).toBeDefined();
      // MCDU distances: T/D from BIG, EGLL from the T/D.
      const rows = within(table).getAllByRole('row');
      const dist = (ident: string) =>
        rows.find((r) => r.querySelector('th')?.textContent === ident)?.children[4]?.textContent;
      expect(dist('(T/D)')).toBe('10');
      expect(dist('EGLL')).toBe('20');
      expect(scrolled).toHaveLength(1);
      expect(scrolled[0]?.getAttribute('aria-current')).toBe('step');
      expect(scrolled[0]?.textContent).toContain('BIG');
    } finally {
      // jsdom has no scrollIntoView of its own.
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });

  it('shows the plan like an F-PLN page, with the active leg from the server', () => {
    renderWith(<FlightPlanPanel />);
    expect(screen.getByText('LFPG/27L → EGLL/27R')).toBeDefined();
    expect(screen.getByText('SID OPAL5A')).toBeDefined();
    expect(screen.getByText('DTG 42 NM')).toBeDefined();
    const table = screen.getByRole('table', { name: 'Flight plan legs' });
    // The SID block opens with a header row naming the procedure and the departure runway.
    expect(within(table).getByText('SID OPAL5A · LFPG/27L')).toBeDefined();
    const rows = within(table).getAllByRole('row').slice(2);
    expect(rows.map((r) => r.getAttribute('aria-current'))).toEqual([null, 'step', null]);
    expect(within(rows[0]!).getByText('+6000')).toBeDefined(); // constraint
    expect(within(rows[1]!).getByText('12.3')).toBeDefined(); // live distance on the active leg
    expect(within(rows[2]!).getByText('DCT')).toBeDefined();
    expect(screen.getByText('Next waypoint in 1:45')).toBeDefined();
  });

  it('loads the latest SimBrief OFP and remembers the pilot', async () => {
    fetchMock.mockImplementation(() => json(200, { plan: PLAN }));
    const client = renderWith(<FlightPlanPanel />, { plan: null, progress: null });
    expect(screen.getByText(/No flight plan/)).toBeDefined();
    fireEvent.change(screen.getByRole('textbox', { name: 'SimBrief username or pilot ID' }), {
      target: { value: 'pilot_1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Load latest OFP' }));
    expect(await screen.findByText('LFPG/27L → EGLL/27R')).toBeDefined();
    const [url, init] = actions()[0] ?? [''];
    expect(url).toBe('/api/v1/flight-plan/simbrief');
    expect(JSON.parse(init?.body as string)).toEqual({ username: 'pilot_1' });
    expect(usePreferencesStore.getState().simBriefPilot).toBe('pilot_1');
    expect(client.getQueryData(queryKeys.flightPlan())).toMatchObject({ id: 'plan-1' });
  });

  it('loads in one tap with the pilot saved in Settings', async () => {
    usePreferencesStore.setState({ simBriefPilot: '123456' });
    fetchMock.mockImplementation(() => json(200, { plan: PLAN }));
    renderWith(<FlightPlanPanel />, { plan: null, progress: null });
    expect(screen.queryByRole('textbox', { name: 'SimBrief username or pilot ID' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Change in Settings' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Load latest OFP' }));
    expect(await screen.findByText('LFPG/27L → EGLL/27R')).toBeDefined();
    expect(JSON.parse(actions()[0]?.[1]?.body as string)).toEqual({ userId: '123456' });
  });

  it('uploads an MSFS .pln file and shows import errors', async () => {
    fetchMock.mockImplementation(() =>
      json(422, {
        type: 'x',
        title: 'Flight plan file not readable',
        status: 422,
        code: 'PLAN_FILE_INVALID',
        detail: 'not an MSFS flight plan (.pln) file',
      }),
    );
    renderWith(<FlightPlanPanel />, { plan: null, progress: null });
    const file = new File(['<html></html>'], 'route.pln', { type: 'application/xml' });
    fireEvent.change(screen.getByLabelText('MSFS flight plan file'), { target: { files: [file] } });
    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'not an MSFS flight plan (.pln) file',
    );
    const [url, init] = actions()[0] ?? [''];
    expect(url).toBe('/api/v1/flight-plan/plan-file');
    expect(JSON.parse(init?.body as string)).toEqual({
      fileName: 'route.pln',
      content: '<html></html>',
    });
  });

  it('clears the plan', async () => {
    fetchMock.mockImplementation(() => json(204, null));
    const client = renderWith(<FlightPlanPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear plan' }));
    await waitFor(() => {
      expect(client.getQueryData(queryKeys.flightPlan())).toBeNull();
    });
    expect(actions()[0]?.[1]?.method).toBe('DELETE');
  });
});

describe('MovingMap with a flight plan', () => {
  it('draws the plan with its active leg and shows the next waypoint', async () => {
    renderWith(<MovingMap />);
    const view = await screen.findByTestId('map-view');
    expect(view.dataset.plan).toBe('plan-1');
    expect(view.dataset.active).toBe('1');
    expect(screen.getByRole('group', { name: 'Next waypoint, BIG' })).toBeDefined();
    expect(
      screen.getByRole('group', { name: 'Distance to next waypoint, 12.3 nautical miles' }),
    ).toBeDefined();
  });

  it('ignores progress that belongs to another plan', async () => {
    renderWith(<MovingMap />, { progress: { ...PROGRESS, planId: 'old' } });
    const view = await screen.findByTestId('map-view');
    expect(view.dataset.active).toBe('');
    expect(screen.queryByRole('group', { name: /Next waypoint/ })).toBeNull();
  });
});
