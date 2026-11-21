import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import {
  buildFlightPlan,
  computeVerticalProfile,
  destinationPoint,
  feet,
  feetPerMinute,
  knots,
  meters,
  nauticalMiles,
  vnavStatus,
  type FlightPlan,
  type VerticalProfile,
} from '@remote-cockpit/domain';
import {
  verticalProfileDtoSchema,
  type VerticalProfileDto,
  type VnavStatusDto,
} from '@remote-cockpit/shared';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { applyServerMessage } from '../../../shared/telemetry/bridge';
import { flightPlanFeatures } from '../../navigation/models/flight-plan-layers';
import { VnavPage } from '../components/VnavPage';
import { chartWindow, profileChart } from '../models/profile-chart';
import {
  ADVICE_VIEW,
  deviationView,
  formatAltitudeConstraint,
  formatDistanceTo,
  formatLevel,
  referenceSummary,
} from '../models/vnav-view';

const NM = 1852;
const east = (nm: number) => destinationPoint({ lat: 45, lon: 5 }, 90, meters(nm * NM));

/** 300 NM east at FL350 with a STAR fix at or below FL110, 40 NM before the destination. */
function makePlan(markers: FlightPlan['markers'] = []): FlightPlan {
  const plan = buildFlightPlan({
    id: 'plan-1',
    source: 'fms',
    importedAt: 0,
    callsign: null,
    origin: { icao: 'ORIG', name: null, position: east(0), runway: null, elevationFt: 0 },
    destination: { icao: 'DEST', name: null, position: east(300), runway: null, elevationFt: 0 },
    alternate: null,
    cruiseAltitudeFt: 35_000,
    route: '',
    approach: null,
    waypoints: [
      {
        ident: 'KERAX',
        name: null,
        kind: 'fix',
        position: east(260),
        via: null,
        segment: 'star',
        plannedAltitudeFt: null,
        constraints: [{ kind: 'altAtOrBelow', altitudeFt: 11_000 }],
      },
      {
        ident: 'DEST',
        name: null,
        kind: 'airport',
        position: east(300),
        via: null,
        segment: 'destination',
        plannedAltitudeFt: null,
      },
    ],
  });
  return { ...plan, markers };
}

function domainProfileOf(plan: FlightPlan): VerticalProfile {
  const result = computeVerticalProfile(plan);
  if (!result.ok) throw new Error(result.error.kind);
  return result.value;
}

/** As the web receives it: parsed with the wire contract. */
const profileOf = (plan: FlightPlan): VerticalProfileDto =>
  verticalProfileDtoSchema.parse(domainProfileOf(plan));

const DOMAIN_PROFILE = domainProfileOf(makePlan());
const PROFILE = profileOf(makePlan());

function statusAt(alongNm: number, deviationFt: number): VnavStatusDto {
  const p = PROFILE.points;
  const base = vnavStatus(DOMAIN_PROFILE, {
    altitudeFt: feet(0),
    verticalSpeedFpm: feetPerMinute(-2_000),
    groundSpeedKt: knots(400),
    onGround: false,
    distanceToDestinationNm: nauticalMiles(PROFILE.totalDistanceNm - alongNm),
  });
  expect(p.length).toBeGreaterThan(2);
  return vnavStatus(DOMAIN_PROFILE, {
    altitudeFt: feet(base.profileAltitudeFt + deviationFt),
    verticalSpeedFpm: feetPerMinute(-2_000),
    groundSpeedKt: knots(400),
    onGround: false,
    distanceToDestinationNm: nauticalMiles(PROFILE.totalDistanceNm - alongNm),
  });
}

function renderPage(profile: VerticalProfileDto | null, status: VnavStatusDto, hasPlan = true) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(queryKeys.verticalProfile(), profile);
  queryClient.setQueryData(queryKeys.vnavStatus(), status);
  render(
    <AppProviders queryClient={queryClient}>
      <VnavPage hasPlan={hasPlan} />
    </AppProviders>,
  );
  return queryClient;
}

beforeEach(() => {
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new TypeError('no network in tests'))),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('VNAV view models', () => {
  it('formats levels, constraints, deviations and distances the pilot way', () => {
    expect(formatLevel(35_000)).toBe('FL350');
    expect(formatLevel(9_000)).toMatch(/^9\s000$/);
    expect(formatAltitudeConstraint({ kind: 'altAt', altitudeFt: 4_000 })).toMatch(/^4\s000$/);
    expect(formatAltitudeConstraint({ kind: 'altAtOrAbove', altitudeFt: 10_000 })).toBe('+FL100');
    expect(formatAltitudeConstraint({ kind: 'altAtOrBelow', altitudeFt: 18_000 })).toBe('-FL180');
    expect(formatAltitudeConstraint({ kind: 'altWindow', lowerFt: 11_000, upperFt: 15_000 })).toBe(
      'FL110-FL150',
    );
    expect(deviationView(350)).toEqual({ text: '+350 HIGH', tone: 'normal' });
    expect(deviationView(-800)).toEqual({ text: '-800 LOW', tone: 'caution' });
    expect(deviationView(2)).toEqual({ text: '0', tone: 'normal' });
    expect(formatDistanceTo(12.34)).toBe('12 NM');
    expect(formatDistanceTo(4.26)).toBe('4.3 NM');
    expect(formatDistanceTo(-1)).toBe('passed');
    expect(ADVICE_VIEW.descendNow).toEqual({ label: 'DESCEND NOW', tone: 'caution' });
  });

  it('summarises the plan source T/D against the computed one', () => {
    expect(referenceSummary(PROFILE)).toBeNull();
    const at = (nm: number) => ({
      kind: 'tod' as const,
      position: east(nm),
      distanceFromOriginNm: nm,
    });
    const tod = PROFILE.tod.distanceFromOriginNm;
    expect(referenceSummary(profileOf(makePlan([at(tod - 1.5)])))).toBe(
      'FMS T/D 1.5 NM before the computed T/D',
    );
    expect(referenceSummary(profileOf(makePlan([at(tod + 2)])))).toBe(
      'FMS T/D 2.0 NM after the computed T/D',
    );
    expect(referenceSummary(profileOf(makePlan([at(tod)])))).toBe(
      'FMS T/D matches the computed T/D',
    );
  });

  it('frames the chart on what matters in each phase', () => {
    expect(chartWindow(PROFILE, null)).toMatchObject({ fromNm: 0, toNm: 300 });
    const climb = statusAt(20, 0);
    expect(climb?.phase).toBe('climb');
    expect(chartWindow(PROFILE, climb).toNm).toBeCloseTo(PROFILE.toc.distanceFromOriginNm + 40);
    const descent = statusAt(PROFILE.tod.distanceFromOriginNm + 20, 0);
    expect(chartWindow(PROFILE, descent).fromNm).toBeCloseTo(PROFILE.tod.distanceFromOriginNm - 30);
  });

  it('places markers, constraints and the aircraft on the chart', () => {
    const g = profileChart(PROFILE, statusAt(PROFILE.tod.distanceFromOriginNm + 10, 500));
    expect(g.markers.map((m) => m.label)).toEqual(['T/D', 'BOD']);
    expect(g.constraints).toEqual([
      expect.objectContaining({ ident: 'KERAX', below: true, above: false, met: true }),
    ]);
    expect(g.aircraft).not.toBeNull();
    expect(g.path.startsWith('M')).toBe(true);
    expect(g.xTicks.at(0)?.label).toBe('0');
    expect(g.yTicks.map((t) => t.label)).toContain('FL300');
    const withRef = profileChart(
      profileOf(makePlan([{ kind: 'tod', position: east(200), distanceFromOriginNm: 200 }])),
      null,
    );
    expect(withRef.referenceTod).not.toBeNull();
  });
});

describe('VNAV page', () => {
  it('shows the advisory profile, the advice and the constraints', () => {
    renderPage(PROFILE, statusAt(PROFILE.tod.distanceFromOriginNm + 10, 1_500));
    expect(screen.getByText('ADVISORY')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('EXPEDITE: SPEEDBRAKES');
    expect(screen.getByRole('img', { name: /Computed vertical profile, advisory/ })).toBeTruthy();
    expect(
      screen.getByRole('group', { name: /Vertical deviation, \+1\s500 HIGH feet/ }),
    ).toBeTruthy();
    expect(screen.getByText(/NEXT CONSTRAINT: KERAX -FL110/)).toBeTruthy();
    const table = screen.getByRole('table', { name: 'Vertical profile points and constraints' });
    const rows = within(table)
      .getAllByRole('row')
      .map((r) => r.textContent);
    expect(rows.slice(1).map((r) => r.split(' ')[0]?.replace(/\d.*/, ''))).toEqual([
      'T/C',
      'T/D',
      'KERAX',
      'BOD',
    ]);
  });

  it('waits for the aircraft before advising', () => {
    renderPage(PROFILE, null);
    expect(screen.getByRole('status').textContent).toContain('Waiting for the aircraft position');
  });

  it('explains why there is no profile', () => {
    renderPage(null, null, false);
    expect(screen.getByText(/No flight plan/)).toBeTruthy();
  });

  it('is kept current by the WebSocket channels', () => {
    const queryClient = renderPage(null, null, true);
    expect(screen.getByText(/cannot be computed/)).toBeTruthy();
    const at = new Date().toISOString();
    expect(
      applyServerMessage(queryClient, {
        v: 1,
        kind: 'event',
        channel: 'vnav',
        seq: 1,
        at,
        payload: PROFILE,
      }),
    ).toBe(true);
    expect(
      applyServerMessage(queryClient, {
        v: 1,
        kind: 'event',
        channel: 'vnav.status',
        seq: 1,
        at,
        payload: statusAt(150, 0),
      }),
    ).toBe(true);
    expect(queryClient.getQueryData(queryKeys.vnavStatus())).toMatchObject({ phase: 'cruise' });
  });
});

describe('computed VNAV markers on the moving map', () => {
  it('are drawn beside the plan markers, labelled advisory', () => {
    const plan = makePlan([{ kind: 'tod', position: east(200), distanceFromOriginNm: 200 }]);
    const markers = flightPlanFeatures(plan, null, [PROFILE.toc, PROFILE.tod, PROFILE.bod])
      .features.filter((f) => f.properties.layer === 'marker')
      .map((f) => ('computed' in f.properties ? [f.properties.name, f.properties.computed] : null));
    expect(markers).toEqual([
      ['T/D', false],
      ['T/C ADV', true],
      ['T/D ADV', true],
      ['BOD ADV', true],
    ]);
  });
});
