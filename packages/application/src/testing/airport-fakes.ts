import type {
  AirportDataError,
  AirportSourceData,
  AirportSummary,
  Icao,
} from '@remote-cockpit/maps';
import { err, ok, type Result } from '@remote-cockpit/shared';
import type { AirportCache, AirportDataSource, CachedAirport } from '../ports/airport-data';

/** Minimal valid airport: one runway 09/27 and one taxiway joining its west threshold. */
export function sampleAirportSourceData(
  icao = 'LFXX',
  overrides: Partial<AirportSourceData> = {},
): AirportSourceData {
  return {
    icao,
    iata: null,
    name: `${icao} Test`,
    reference: { lat: 49.01, lon: 2.55 },
    elevationM: 100,
    runways: [
      {
        id: `${icao}:rwy`,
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
        id: `${icao}:twy`,
        kind: 'taxiway',
        name: 'A',
        centerline: [
          { lat: 49.012, lon: 2.51 },
          { lat: 49.01, lon: 2.51 },
        ],
        widthM: 23,
      },
    ],
    areas: [],
    stands: [],
    holdingPoints: [],
    hotspots: [],
    source: { provider: 'fake', attribution: 'fake data', fetchedAt: 0 },
    ...overrides,
  };
}

/** Scriptable airport provider that counts its calls. */
export class FakeAirportDataSource implements AirportDataSource {
  readonly name = 'fake';
  readonly airports = new Map<string, AirportSourceData>();
  readonly nearby: AirportSummary[] = [];
  /** When set, every call fails with this error. */
  failure: AirportDataError | null = null;
  fetchCount = 0;
  searchCount = 0;
  private gate: Promise<void> | null = null;
  private release: (() => void) | null = null;

  /** Makes `fetchAirport` wait until `resume()` (to test request coalescing). */
  hold(): void {
    this.gate = new Promise((resolve) => {
      this.release = resolve;
    });
  }

  resume(): void {
    this.release?.();
    this.gate = null;
  }

  async fetchAirport(icao: Icao): Promise<Result<AirportSourceData, AirportDataError>> {
    this.fetchCount += 1;
    if (this.gate) await this.gate;
    if (this.failure) return err(this.failure);
    const airport = this.airports.get(icao);
    return airport ? ok(airport) : err({ kind: 'notFound', icao });
  }

  findAirportsNear(): Promise<Result<readonly AirportSummary[], AirportDataError>> {
    this.searchCount += 1;
    return Promise.resolve(this.failure ? err(this.failure) : ok([...this.nearby]));
  }
}

export class InMemoryAirportCache implements AirportCache {
  readonly entries = new Map<string, CachedAirport>();
  failing = false;

  read(icao: Icao): Promise<CachedAirport | null> {
    if (this.failing) return Promise.reject(new Error('cache read failed'));
    return Promise.resolve(this.entries.get(icao) ?? null);
  }

  write(icao: Icao, entry: CachedAirport): Promise<void> {
    if (this.failing) return Promise.reject(new Error('cache write failed'));
    this.entries.set(icao, entry);
    return Promise.resolve();
  }

  list(): Promise<readonly CachedAirport[]> {
    if (this.failing) return Promise.reject(new Error('cache list failed'));
    return Promise.resolve([...this.entries.values()]);
  }
}
