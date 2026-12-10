import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Airport } from '@remote-cockpit/maps';
import { airportResponseSchema, nearestAirportResponseSchema } from '@remote-cockpit/shared';
import { ApiError, getJson } from '../../../shared/api/http-client';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePaired } from '../../../shared/api/use-server-query';
import { useAirportSelectionStore } from '../state/airport-selection-store';

export interface AircraftFix {
  readonly lat: number;
  readonly lon: number;
  readonly onGround: boolean;
}

const NEAREST_GRID_DEG = 0.05;
const cellOf = (fix: AircraftFix): string =>
  `${String(Math.round(fix.lat / NEAREST_GRID_DEG))}:${String(Math.round(fix.lon / NEAREST_GRID_DEG))}`;

/** Client errors (unknown ICAO, bad input) will not fix themselves: retry only server trouble. */
const retryServerErrors = (failures: number, error: Error): boolean =>
  failures < 2 && !(error instanceof ApiError && error.status !== null && error.status < 500);

/**
 * An airport's layout, one cache entry shared by the diagram and the performance prefill. `retry`
 * defaults to retrying server trouble only.
 */
export function useAirportLayout(
  icao: string | null,
  retry: typeof retryServerErrors | false = retryServerErrors,
) {
  const paired = usePaired();
  return useQuery({
    queryKey: queryKeys.airport(icao),
    queryFn: ({ signal }) =>
      getJson(`/api/v1/airports/${encodeURIComponent(icao ?? '')}`, airportResponseSchema, signal),
    enabled: paired && icao !== null,
    staleTime: 60 * 60 * 1000,
    retry,
  });
}

export type AirportMapStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface AirportMapState {
  readonly mode: 'auto' | 'manual';
  /** ICAO being shown or loaded; `null` in auto mode before a nearest airport is known. */
  readonly icao: string | null;
  readonly airport: Airport | null;
  readonly status: AirportMapStatus;
  readonly error: string | null;
  /** Served from the server's expired cache because the data provider is unavailable. */
  readonly stale: boolean;
}

/**
 * The airport the diagram shows (FR-NAV-03). In auto mode the nearest airport is looked up while
 * the aircraft is on the ground (once per ~5 km cell) and kept after take-off.
 */
export function useAirportMap(fix: AircraftFix | null): AirportMapState {
  const paired = usePaired();
  const selection = useAirportSelectionStore((state) => state.selection);
  const cell = fix?.onGround ? cellOf(fix) : null;

  const nearest = useQuery({
    queryKey: queryKeys.nearestAirport(cell),
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ lat: String(fix?.lat), lon: String(fix?.lon) });
      return getJson(
        `/api/v1/airports/nearest?${params.toString()}`,
        nearestAirportResponseSchema,
        signal,
      );
    },
    enabled: paired && selection.mode === 'auto' && cell !== null && fix !== null,
    // Keep the last nearest airport after take-off (the key changes but the query is disabled).
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    retry: retryServerErrors,
  });

  const icao = selection.mode === 'manual' ? selection.icao : (nearest.data?.airport?.icao ?? null);
  const layout = useAirportLayout(icao);

  const failure = layout.error ?? (selection.mode === 'auto' ? nearest.error : null);
  const status: AirportMapStatus = failure
    ? 'error'
    : layout.data
      ? 'ready'
      : layout.isFetching || nearest.isFetching
        ? 'loading'
        : 'idle';
  return {
    mode: selection.mode,
    icao,
    airport: layout.data?.airport ?? null,
    status,
    error: failure ? failure.message : null,
    stale: layout.data?.stale ?? false,
  };
}
