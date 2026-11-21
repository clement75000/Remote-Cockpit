import { parseMetar, type Metar, type Timestamp } from '@remote-cockpit/domain';
import { err, ok, type Result } from '@remote-cockpit/shared';
import type { Clock } from '../ports/clock';
import type { MetarSource, WeatherSourceError } from '../ports/weather';

/** METARs are issued every 30 or 60 minutes; five minutes keeps a SPECI from going unseen long. */
export const METAR_TTL_MS = 5 * 60_000;
/** Most stations a pilot can ask for at once (origin, destination, alternates, en route). */
export const MAX_METAR_STATIONS = 12;

export interface MetarReport {
  readonly station: string;
  /** `null` when the station has no current report. */
  readonly raw: string | null;
  /** `null` when there is no report, or it could not be decoded (the raw text is still shown). */
  readonly metar: Metar | null;
  readonly fetchedAt: Timestamp;
}

export interface WeatherServiceOptions {
  readonly source: MetarSource;
  readonly clock: Clock;
  readonly ttlMs?: number;
  readonly onError?: (error: WeatherSourceError) => void;
}

/**
 * Live METARs (FR-OPS-10, METAR part), shared by every client: one request per batch of stations
 * whose cached report is older than the TTL. When the source is down, the last reports are served.
 */
export class WeatherService {
  private readonly cache = new Map<string, { raw: string | null; fetchedAt: Timestamp }>();

  constructor(private readonly options: WeatherServiceOptions) {}

  async metars(stations: readonly string[]): Promise<Result<MetarReport[], WeatherSourceError>> {
    const wanted = [...new Set(stations.map((station) => station.trim().toUpperCase()))].filter(
      Boolean,
    );
    const now = this.options.clock.now();
    const ttl = this.options.ttlMs ?? METAR_TTL_MS;
    const due = wanted.filter((station) => {
      const cached = this.cache.get(station);
      return !cached || now - cached.fetchedAt >= ttl;
    });
    if (due.length > 0) {
      const result = await this.options.source.fetchMetars(due);
      if (result.ok) {
        for (const station of due)
          this.cache.set(station, { raw: result.value.get(station) ?? null, fetchedAt: now });
      } else {
        this.options.onError?.(result.error);
        if (wanted.every((station) => !this.cache.has(station))) return err(result.error);
      }
    }
    return ok(
      wanted.flatMap((station) => {
        const cached = this.cache.get(station);
        if (!cached) return [];
        return [
          {
            station,
            raw: cached.raw,
            metar: cached.raw === null ? null : parseMetar(cached.raw, now),
            fetchedAt: cached.fetchedAt,
          },
        ];
      }),
    );
  }
}
