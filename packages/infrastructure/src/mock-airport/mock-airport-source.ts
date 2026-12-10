import type { AirportCache, AirportDataSource } from '@remote-cockpit/application';
import { distanceBetween, type GeoPoint, METERS_PER_FOOT } from '@remote-cockpit/domain';
import type { AirportSourceData, AirportSummary, Icao } from '@remote-cockpit/maps';
import { err, ok } from '@remote-cockpit/shared';
import { LFPG_MOCK_DEPARTURE as DEPARTURE, type MockLeg } from '../mock-simulator/lfpg-departure';
import { MOCK_FIELD_ELEVATION_FT } from '../mock-simulator/scenario';

/**
 * Airport data for the Mock provider (dev, demos, e2e) without network access: the part of real
 * Paris-CDG (OpenStreetMap) the mock flight uses. Stand R01, the taxiways N, B, Q and Q5 (plus
 * the unnamed link) along the route, the holding point of 27L and runway 09R/27L. The mock
 * aircraft therefore really follows these centrelines, and taxi clearances use real names.
 */
export const MOCK_AIRPORT_ICAO = 'LFPG';

function taxiways(legs: readonly MockLeg[], prefix: string) {
  return legs.map((leg, index) => ({
    id: `mock:${prefix}${String(index)}`,
    kind: leg.name === null ? ('taxilane' as const) : ('taxiway' as const),
    name: leg.name,
    centerline: [...leg.points],
    widthM: null,
  }));
}

function buildMockAirport(fetchedAt: number): AirportSourceData {
  const { runway, stand, holdingPoint } = DEPARTURE;
  const [first] = runway.centerline;
  const last = runway.centerline.at(-1);
  const reference: GeoPoint = last
    ? { lat: (first.lat + last.lat) / 2, lon: (first.lon + last.lon) / 2 }
    : stand.position;
  return {
    icao: MOCK_AIRPORT_ICAO,
    iata: 'CDG',
    name: 'Paris-Charles-de-Gaulle (mock: departure route only)',
    reference,
    elevationM: MOCK_FIELD_ELEVATION_FT * METERS_PER_FOOT,
    runways: [
      {
        id: 'mock:runway',
        ref: runway.ref,
        centerline: [...runway.centerline],
        widthM: runway.widthM,
        surface: 'asphalt',
      },
    ],
    taxiways: [...taxiways(DEPARTURE.taxi, 'taxi'), ...taxiways(DEPARTURE.lineUp, 'lineup')],
    areas: [],
    stands: [{ id: 'mock:stand', kind: 'stand', name: stand.name, position: stand.position }],
    holdingPoints: [{ id: 'mock:hold', name: holdingPoint.name, position: holdingPoint.position }],
    hotspots: [],
    source: {
      provider: 'mock',
      attribution: '© OpenStreetMap contributors (ODbL), mock subset',
      fetchedAt,
    },
  };
}

/**
 * The mock airport is built in memory from code, so caching it on disk only risks serving an
 * outdated layout after the mock changes: use this cache with the mock source.
 */
export const noAirportCache: AirportCache = {
  read: () => Promise.resolve(null),
  write: () => Promise.resolve(),
  list: () => Promise.resolve([]),
};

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
