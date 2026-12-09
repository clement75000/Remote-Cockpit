import { distanceBetween, type GeoPoint, toRadians } from '@remote-cockpit/domain';
import {
  buildAirport,
  parseIcao,
  type Airport,
  type AirportDataError,
  type AirportSourceData,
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
/** Margin around a cached airport's surfaces within which the aircraft counts as "at" it. */
const FOOTPRINT_MARGIN_M = 500;
const METRES_PER_DEG_LAT = 111_320;

/** Where a cached airport lies: its surfaces' bounding box, widened by the margin. */
interface Footprint {
  readonly summary: AirportSummary;
  readonly provider: string;
  readonly south: number;
  readonly north: number;
  readonly west: number;
  readonly east: number;
}

function footprintOf(data: AirportSourceData): Footprint {
  const lines: (readonly GeoPoint[])[] = [
    [data.reference],
    ...data.runways.map((r) => r.centerline),
    ...data.taxiways.map((t) => t.centerline),
    ...data.areas.map((a) => a.outline),
    data.stands.map((s) => s.position),
  ];
  // A loop, not Math.min(...points): a large airport has more points than arguments allowed.
  let { lat: south, lon: west } = data.reference;
  let north = south;
  let east = west;
  for (const line of lines)
    for (const { lat, lon } of line) {
      south = Math.min(south, lat);
      north = Math.max(north, lat);
      west = Math.min(west, lon);
      east = Math.max(east, lon);
    }
  const dLat = FOOTPRINT_MARGIN_M / METRES_PER_DEG_LAT;
  const dLon = dLat / Math.max(Math.cos(toRadians(data.reference.lat)), 0.01);
  return {
    summary: { icao: data.icao, name: data.name, reference: data.reference },
    provider: data.source.provider,
    south: south - dLat,
    north: north + dLat,
    west: west - dLon,
    east: east + dLon,
  };
}

/** `09L`, `9L` and ` 9l ` name the same runway end. */
const normaliseDesignator = (designator: string): string =>
  designator
    .trim()
    .toUpperCase()
    .replace(/^0+(?=\d)/, '');

const contains = (f: Footprint, p: GeoPoint): boolean =>
  p.lat >= f.south && p.lat <= f.north && p.lon >= f.west && p.lon <= f.east;

/**
 * Airport map use cases (IAirportMapService, Phase 3). Shields the provider: every airport is
 * fetched at most once per `maxAgeMs`, concurrent requests share one fetch, and an expired cache
 * entry is still served (marked stale) when the provider is down.
 */
export class AirportMapService {
  private readonly memory = new Map<string, { airport: Airport; storedAt: number }>();
  private readonly inFlight = new Map<string, Promise<Result<AirportResult, AirportDataError>>>();
  private readonly nearby = new Map<string, readonly AirportSummary[]>();
  /** Footprints of the airports in the persistent cache, loaded on first use. */
  private footprints: Promise<Map<string, Footprint>> | null = null;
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

  /**
   * Threshold of runway `designator` (`27L`, `9`) at `icao`, or `null` when the airport or the
   * runway is unknown. Never fails: callers use it to refine a position they already have.
   */
  async runwayThreshold(icao: string, designator: string): Promise<GeoPoint | null> {
    const code = parseIcao(icao);
    if (!code.ok) return null;
    const result = await this.getAirport(code.value);
    if (!result.ok) return null;
    const wanted = normaliseDesignator(designator);
    for (const runway of result.value.airport.runways)
      for (const end of runway.ends)
        if (normaliseDesignator(end.designator) === wanted) return end.threshold;
    return null;
  }

  /**
   * The airport the aircraft is at or near. Standing on an airport already cached answers without
   * the provider (offline, and instant after a restart); otherwise the provider is searched.
   */
  async findNearest(point: GeoPoint): Promise<Result<NearestAirport | null, AirportDataError>> {
    const key = `${String(Math.round(point.lat / NEAREST_GRID_DEG))}:${String(Math.round(point.lon / NEAREST_GRID_DEG))}`;
    let candidates = this.nearby.get(key);
    if (!candidates) {
      const local = await this.cachedAirportAt(point);
      if (local) return ok({ ...local, distanceM: distanceBetween(point, local.reference) });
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
      if (this.footprints) (await this.footprints).set(icao, footprintOf(fetched.value));
      return ok({ airport, stale: false });
    }
    if (fetched.error.kind === 'unavailable' && cached)
      return ok({ airport: buildAirport(cached.data), stale: true });
    return err(fetched.error);
  }

  /** The cached airport (of this provider) whose footprint contains the point; the closest wins. */
  private async cachedAirportAt(point: GeoPoint): Promise<AirportSummary | null> {
    this.footprints ??= this.loadFootprints();
    let best: { summary: AirportSummary; distanceM: number } | null = null;
    for (const footprint of (await this.footprints).values()) {
      if (footprint.provider !== this.options.source.name || !contains(footprint, point)) continue;
      const distanceM = distanceBetween(point, footprint.summary.reference);
      if (!best || distanceM < best.distanceM) best = { summary: footprint.summary, distanceM };
    }
    return best?.summary ?? null;
  }

  private async loadFootprints(): Promise<Map<string, Footprint>> {
    const footprints = new Map<string, Footprint>();
    try {
      for (const entry of await this.options.cache.list())
        footprints.set(entry.data.icao, footprintOf(entry.data));
    } catch (error) {
      this.options.onCacheError?.(error); // no shortcut then: the provider is searched
    }
    return footprints;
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
