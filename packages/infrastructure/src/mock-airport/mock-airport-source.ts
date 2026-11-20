import type { AirportDataSource } from '@remote-cockpit/application';
import { destinationPoint, distanceBetween, meters, type GeoPoint } from '@remote-cockpit/domain';
import type { AirportSourceData, AirportSummary, Icao } from '@remote-cockpit/maps';
import { err, ok } from '@remote-cockpit/shared';
import { initialKinematicState, step } from '../mock-simulator/kinematics';
import { LFPG_START, MOCK_SCENARIO, type ScenarioSegment } from '../mock-simulator/scenario';

/**
 * Airport data for the Mock provider (dev, demos, e2e). The layout is traced from the mock
 * flight itself, so the mock aircraft really leaves its stand, follows taxiway A then B, stops
 * at holding point B1 and lines up on runway 36: every airport feature can be exercised without
 * network access. The geometry is synthetic, and the name says so.
 */
export const MOCK_AIRPORT_ICAO = 'LFPG';
const SAMPLE_DT_S = 0.1; // the Mock provider's default 10 Hz
const RUNWAY_LENGTH_M = 3000;

function trace(segments: readonly ScenarioSegment[]): GeoPoint[][] {
  let state = initialKinematicState();
  return segments.map((segment) => {
    const points: GeoPoint[] = [{ lat: state.lat, lon: state.lon }];
    const steps = Math.round(segment.durationS / SAMPLE_DT_S);
    for (let i = 1; i <= steps; i += 1) {
      state = step(state, segment, SAMPLE_DT_S);
      if (i % 10 === 0 || i === steps) points.push({ lat: state.lat, lon: state.lon });
    }
    return points;
  });
}

const square = (centre: GeoPoint, halfSideM: number): GeoPoint[] => {
  const corners = [45, 135, 225, 315, 45].map((bearing) =>
    destinationPoint(centre, bearing, meters(halfSideM * Math.SQRT2)),
  );
  return corners;
};

function buildMockAirport(fetchedAt: number): AirportSourceData {
  const [, taxiA = [], turn = [], taxiB = [], roll = []] = trace(MOCK_SCENARIO.slice(0, 5));
  const stand: GeoPoint = { lat: LFPG_START.lat, lon: LFPG_START.lon };
  const lineUp = roll[0] ?? stand;
  const rollEnd = roll.at(-1) ?? stand;
  const runwayHeading = (LFPG_START.headingDeg + 90) % 360; // after the 90° taxi turn
  const runwayEnd = destinationPoint(lineUp, runwayHeading, meters(RUNWAY_LENGTH_M));
  // Holding point B1 a little before the runway, measured back along taxiway B.
  const holdingPoint =
    taxiB.find((p) => distanceBetween(p, lineUp) <= 90) ?? taxiB.at(-1) ?? lineUp;

  return {
    icao: MOCK_AIRPORT_ICAO,
    iata: null,
    name: 'Mock airport (scenario layout)',
    reference: rollEnd,
    elevationM: LFPG_START.altitudeFt * 0.3048,
    runways: [
      {
        id: 'mock:rwy36',
        ref: '36/18',
        centerline: [lineUp, runwayEnd],
        widthM: 45,
        surface: 'asphalt',
      },
    ],
    taxiways: [
      { id: 'mock:twyA', kind: 'taxiway', name: 'A', centerline: taxiA, widthM: 23 },
      {
        id: 'mock:twyB',
        kind: 'taxiway',
        name: 'B',
        centerline: [...turn, ...taxiB.slice(1)],
        widthM: 23,
      },
    ],
    areas: [{ id: 'mock:apron', kind: 'apron', name: 'Apron 1', outline: square(stand, 120) }],
    stands: [{ id: 'mock:stand', kind: 'stand', name: 'M1', position: stand }],
    holdingPoints: [{ id: 'mock:B1', name: 'B1', position: holdingPoint }],
    hotspots: [],
    source: { provider: 'mock', attribution: 'Synthetic mock data', fetchedAt },
  };
}

export class MockAirportDataSource implements AirportDataSource {
  readonly name = 'mock';

  constructor(private readonly now: () => number) {}

  fetchAirport(icao: Icao) {
    return Promise.resolve(
      icao === MOCK_AIRPORT_ICAO
        ? ok(buildMockAirport(this.now()))
        : err({ kind: 'notFound' as const, icao }),
    );
  }

  findAirportsNear(point: GeoPoint, radiusM: number) {
    const airport = buildMockAirport(this.now());
    const summary: AirportSummary = {
      icao: airport.icao,
      name: airport.name,
      reference: airport.reference,
    };
    return Promise.resolve(
      ok(distanceBetween(point, airport.reference) <= radiusM ? [summary] : []),
    );
  }
}
