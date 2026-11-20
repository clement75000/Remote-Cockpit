import type { GeoPoint } from '@remote-cockpit/domain';
import { err, ok, type Result } from '@remote-cockpit/shared';
import type {
  AirportDataError,
  AirportSourceData,
  AirportSummary,
  Icao,
} from '../../core/airport/airport';
import {
  aerodromeBoundingBox,
  mapAirport,
  mapAirportSummaries,
  pickAerodrome,
} from './overpass-mapper';
import { aerodromeQuery, airportFeaturesQuery, nearbyAerodromesQuery } from './overpass-queries';
import { overpassResponseSchema, type OverpassResponse } from './overpass-schema';

/** Minimal HTTP seam, so this adapter needs neither DOM nor Node types and is easy to fake. */
export interface HttpResponse {
  readonly status: number;
  json(): Promise<unknown>;
}
export type HttpPostForm = (
  url: string,
  form: Readonly<Record<string, string>>,
) => Promise<HttpResponse>;

export interface OverpassRetryPolicy {
  /** Total tries per query, across all endpoints. */
  readonly attempts: number;
  /** Wait before the second try; doubled before each further try. */
  readonly baseDelayMs: number;
}

export interface OverpassAirportSourceOptions {
  readonly http: HttpPostForm;
  /**
   * Interpreter endpoints, tried in turn (e.g. a private instance first, then the public one).
   * At least one, e.g. `https://overpass-api.de/api/interpreter`.
   */
  readonly endpoints: readonly string[];
  readonly now: () => number;
  /** Waits between retries (a timer in production, instant in tests). */
  readonly sleep: (ms: number) => Promise<void>;
  readonly retry?: OverpassRetryPolicy;
}

export const DEFAULT_OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter';

/**
 * The public instance answers "at capacity" (HTTP 502/504) or 429 when its queue is full and
 * asks clients to retry with exponential backoff: 5 tries over about 30 s of waiting.
 */
export const DEFAULT_OVERPASS_RETRY: OverpassRetryPolicy = { attempts: 5, baseDelayMs: 2_000 };

/**
 * Airport data from OpenStreetMap through the Overpass API (ADR-0006). Two requests per airport
 * (aerodrome, then its features); results are cached by the application layer, which keeps usage
 * well inside the public instance's fair-use policy (https://dev.overpass-api.de/overpass-doc/en/preface/commons.html).
 */
export class OverpassAirportSource {
  readonly name = 'overpass';

  constructor(private readonly options: OverpassAirportSourceOptions) {}

  async fetchAirport(icao: Icao): Promise<Result<AirportSourceData, AirportDataError>> {
    const lookup = await this.query(aerodromeQuery(icao));
    if (!lookup.ok) return lookup;
    const aerodrome = pickAerodrome(lookup.value.elements);
    const bbox = aerodrome ? aerodromeBoundingBox(aerodrome) : null;
    if (!aerodrome || !bbox) return err({ kind: 'notFound', icao });

    const features = await this.query(airportFeaturesQuery(bbox));
    if (!features.ok) return features;
    const airport = mapAirport(aerodrome, features.value.elements, this.options.now());
    return airport
      ? ok(airport)
      : err({ kind: 'invalidData', reason: 'aerodrome without position' });
  }

  async findAirportsNear(
    point: GeoPoint,
    radiusM: number,
  ): Promise<Result<readonly AirportSummary[], AirportDataError>> {
    const response = await this.query(nearbyAerodromesQuery(point, radiusM));
    return response.ok ? ok(mapAirportSummaries(response.value.elements)) : response;
  }

  /** One query, retried with exponential backoff while the provider is merely unavailable. */
  private async query(ql: string): Promise<Result<OverpassResponse, AirportDataError>> {
    const { endpoints, sleep, retry = DEFAULT_OVERPASS_RETRY } = this.options;
    let result: Result<OverpassResponse, AirportDataError> = err({
      kind: 'unavailable',
      reason: 'no Overpass endpoint configured',
    });
    for (let attempt = 0; attempt < retry.attempts && endpoints.length > 0; attempt += 1) {
      if (attempt > 0) await sleep(retry.baseDelayMs * 2 ** (attempt - 1));
      const endpoint = endpoints[attempt % endpoints.length] ?? DEFAULT_OVERPASS_ENDPOINT;
      result = await this.queryOnce(endpoint, ql);
      if (result.ok || result.error.kind !== 'unavailable') return result;
    }
    return result;
  }

  private async queryOnce(
    endpoint: string,
    ql: string,
  ): Promise<Result<OverpassResponse, AirportDataError>> {
    let response: HttpResponse;
    try {
      response = await this.options.http(endpoint, { data: ql });
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'request failed';
      return err({ kind: 'unavailable', reason: `Overpass unreachable: ${reason}` });
    }
    // 429 (rate limited) and 504 (server busy) are the public instance's back-pressure signals.
    if (response.status === 429 || response.status >= 500)
      return err({
        kind: 'unavailable',
        reason: `Overpass busy (HTTP ${String(response.status)})`,
      });
    if (response.status !== 200)
      return err({ kind: 'invalidData', reason: `Overpass HTTP ${String(response.status)}` });
    const body = overpassResponseSchema.safeParse(await response.json().catch(() => null));
    if (!body.success) return err({ kind: 'invalidData', reason: 'unexpected Overpass response' });
    // A remark means the server ran out of time or memory: the result is incomplete, retry.
    if (body.data.remark)
      return err({ kind: 'unavailable', reason: `Overpass: ${body.data.remark}` });
    return ok(body.data);
  }
}
