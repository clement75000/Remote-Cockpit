import { distanceBetween, type GeoPoint } from '@remote-cockpit/domain';
import {
  buildAirport,
  type Airport,
  type AirportDataError,
  type AirportSummary,
  type Icao,
} from '@remote-cockpit/maps';
import { err, ok, type Result } from '@remote-cockpit/shared';
import type { AirportCache, AirportDataSource, CachedAirport } from '../ports/airport-data';
import type { Clock } from '../ports/clock';

export interface AirportResult {
  readonly airport: Airport;
  /** Served from an expired cache entry because the provider is unavailable. */
  readonly stale: boolean;
}

export interface NearestAirport extends AirportSummary {
  readonly distanceM: number;
}

export interface AirportMapServiceOptions {
  readonly source: AirportDataSource;
  readonly cache: AirportCache;
  readonly clock: Clock;
  /** Cache entries older than this are refreshed (default 28 days: airports change rarely). */
  readonly maxAgeMs?: number;
  /** Built airports kept in memory (default 8). */
  readonly memoryEntries?: number;
  readonly onCacheError?: (error: unknown) => void;
}

const DAY_MS = 86_400_000;
/** Search radius for "nearest airport": covers any aerodrome the aircraft can be standing on. */
export const NEAREST_AIRPORT_RADIUS_M = 10_000;
/** Nearest-airport answers are reused within a ~5 km grid cell (0.05°). */
const NEAREST_GRID_DEG = 0.05;
const NEAREST_ENTRIES = 64;

/**
 * Airport map use cases (IAirportMapService, Phase 3). Shields the provider: every airport is
 * fetched at most once per `maxAgeMs`, concurrent requests share one fetch, and an expired cache
 * entry is still served (marked stale) when the provider is down.
 */
export class AirportMapService {
  private readonly memory = new Map<string, { airport: Airport; storedAt: number }>();
  private readonly inFlight = new Map<string, Promise<Result<AirportResult, AirportDataError>>>();
  private readonly nearby = new Map<string, readonly AirportSummary[]>();
  private readonly maxAgeMs: number;
  private readonly memoryEntries: number;

  constructor(private readonly options: AirportMapServiceOptions) {
    this.maxAgeMs = options.maxAgeMs ?? 28 * DAY_MS;
    this.memoryEntries = options.memoryEntries ?? 8;
  }

  getAirport(icao: Icao): Promise<Result<AirportResult, AirportDataError>> {
    const remembered = this.memory.get(icao);
    if (remembered && this.isFresh(remembered.storedAt)) {
      this.remember(icao, remembered.airport, remembered.storedAt); // refresh LRU position
      return Promise.resolve(ok({ airport: remembered.airport, stale: false }));
    }
    const pending = this.inFlight.get(icao);
    if (pending) return pending;
    const load = this.load(icao).finally(() => {
      this.inFlight.delete(icao);
    });
    this.inFlight.set(icao, load);
    return load;
  }

  async findNearest(point: GeoPoint): Promise<Result<NearestAirport | null, AirportDataError>> {
    const key = `${String(Math.round(point.lat / NEAREST_GRID_DEG))}:${String(Math.round(point.lon / NEAREST_GRID_DEG))}`;
    let candidates = this.nearby.get(key);
    if (!candidates) {
      const found = await this.options.source.findAirportsNear(point, NEAREST_AIRPORT_RADIUS_M);
      if (!found.ok) return found;
      candidates = found.value;
      if (this.nearby.size >= NEAREST_ENTRIES) {
        const oldest = this.nearby.keys().next();
        if (!oldest.done) this.nearby.delete(oldest.value);
      }
      this.nearby.set(key, candidates);
    }
    let best: NearestAirport | null = null;
    for (const candidate of candidates) {
      const distanceM = distanceBetween(point, candidate.reference);
      if (!best || distanceM < best.distanceM) best = { ...candidate, distanceM };
    }
    return ok(best);
  }

  private async load(icao: Icao): Promise<Result<AirportResult, AirportDataError>> {
    // Entries written by another provider (e.g. the mock airport) never stand in for this one.
    const entry = await this.readCache(icao);
    const cached = entry?.data.source.provider === this.options.source.name ? entry : null;
    if (cached && this.isFresh(cached.storedAt)) {
      const airport = buildAirport(cached.data);
      this.remember(icao, airport, cached.storedAt);
      return ok({ airport, stale: false });
    }

    const fetched = await this.options.source.fetchAirport(icao);
    if (fetched.ok) {
      const storedAt = this.options.clock.now();
      const airport = buildAirport(fetched.value);
      this.remember(icao, airport, storedAt);
      await this.writeCache(icao, { data: fetched.value, storedAt });
      return ok({ airport, stale: false });
    }
    if (fetched.error.kind === 'unavailable' && cached)
      return ok({ airport: buildAirport(cached.data), stale: true });
    return err(fetched.error);
  }

  private isFresh(storedAt: number): boolean {
    return this.options.clock.now() - storedAt < this.maxAgeMs;
  }

  private remember(icao: Icao, airport: Airport, storedAt: number): void {
    this.memory.delete(icao);
    this.memory.set(icao, { airport, storedAt });
    while (this.memory.size > this.memoryEntries) {
      const oldest = this.memory.keys().next();
      if (oldest.done) break;
      this.memory.delete(oldest.value);
    }
  }

  private async readCache(icao: Icao): Promise<CachedAirport | null> {
    try {
      return await this.options.cache.read(icao);
    } catch (error) {
      this.options.onCacheError?.(error);
      return null;
    }
  }

  private async writeCache(icao: Icao, entry: CachedAirport): Promise<void> {
    try {
      await this.options.cache.write(icao, entry);
    } catch (error) {
      // A failed write only costs a refetch next time; the pilot still gets the airport.
      this.options.onCacheError?.(error);
    }
  }
}
