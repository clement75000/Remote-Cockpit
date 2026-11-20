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

export interface OverpassAirportSourceOptions {
  readonly http: HttpPostForm;
  /** Interpreter endpoint, e.g. `https://overpass-api.de/api/interpreter`. */
  readonly endpoint: string;
  readonly now: () => number;
}

export const DEFAULT_OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter';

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
    if (features.value.remark)
      return err({ kind: 'unavailable', reason: `Overpass: ${features.value.remark}` });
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

  private async query(ql: string): Promise<Result<OverpassResponse, AirportDataError>> {
    let response: HttpResponse;
    try {
      response = await this.options.http(this.options.endpoint, { data: ql });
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
    return body.success
      ? ok(body.data)
      : err({ kind: 'invalidData', reason: 'unexpected Overpass response' });
  }
}
