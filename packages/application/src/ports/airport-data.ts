import type { GeoPoint } from '@remote-cockpit/domain';
import type {
  AirportDataError,
  AirportSourceData,
  AirportSummary,
  Icao,
} from '@remote-cockpit/maps';
import type { Result } from '@remote-cockpit/shared';

/** Port for airport layout providers (OSM Overpass today; OpenAIP or Navigraph later). */
export interface AirportDataSource {
  readonly name: string;
  fetchAirport(icao: Icao): Promise<Result<AirportSourceData, AirportDataError>>;
  findAirportsNear(
    point: GeoPoint,
    radiusM: number,
  ): Promise<Result<readonly AirportSummary[], AirportDataError>>;
}

export interface CachedAirport {
  readonly data: AirportSourceData;
  /** When the entry was written (ms since epoch). */
  readonly storedAt: number;
}

/** Persistent airport cache (NFR-15: airport data usable offline once fetched). */
export interface AirportCache {
  read(icao: Icao): Promise<CachedAirport | null>;
  write(icao: Icao, entry: CachedAirport): Promise<void>;
  /** Every readable entry; used once per process to answer "nearest airport" offline. */
  list(): Promise<readonly CachedAirport[]>;
}
