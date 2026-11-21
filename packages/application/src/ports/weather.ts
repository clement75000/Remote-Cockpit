import type { Result } from '@remote-cockpit/shared';

export interface WeatherSourceError {
  readonly kind: 'unavailable';
  readonly reason: string;
}

/**
 * Port: raw METAR reports by station. Stations without a report are simply missing from the map
 * (an unknown or closed station is not an error).
 */
export interface MetarSource {
  fetchMetars(
    stations: readonly string[],
  ): Promise<Result<ReadonlyMap<string, string>, WeatherSourceError>>;
}
